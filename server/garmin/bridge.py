#!/usr/bin/env python3
"""Bridge between Trainerr (Node server) and Garmin Connect.

One JSON command per line on standard input, one JSON reply per line
on standard output. The server opens one bridge per batch of uploads: a single
login to Garmin, then the commands in sequence.

Commands: login, mfa, logout, activity, sets. The password only passes
through: only the token returned by Garmin is written, in GARMIN_TOKENS.
"""

from __future__ import annotations

import copy
import json
import os
import sys
import time
from datetime import datetime
from typing import Any, Callable

# Tolerated gap between the session time and that of an activity already there.
MATCH_SECONDS = 90
# Number of re-reads of the sets before concluding that Garmin did not keep them.
READ_TRIES = 4


def _kind(error: Exception) -> str:
    name = type(error).__name__
    if "Authentication" in name:
        return "auth"
    if "TooManyRequests" in name:
        return "rate"
    return "other"


def _failure(error: Exception) -> dict[str, Any]:
    text = (str(error) or type(error).__name__).strip().splitlines()[0][:300]
    return {"ok": False, "error": text, "kind": _kind(error)}


def _parse_local(value: Any) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        return datetime.fromisoformat(value.strip().replace(" ", "T")[:19])
    except ValueError:
        return None


class Bridge:
    def __init__(
        self,
        make_client: Callable[..., Any],
        tokens: str,
        pause: float = 1.0,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._make = make_client
        self._tokens = tokens
        self._pause = pause
        self._sleep = sleep
        self._garmin: Any = None

    def handle(self, cmd: dict[str, Any]) -> dict[str, Any]:
        handler = getattr(self, f"_cmd_{cmd.get('cmd')}", None)
        if handler is None:
            return {"ok": False, "error": f"commande inconnue : {cmd.get('cmd')}", "kind": "other"}
        try:
            return handler(cmd)
        except Exception as error:  # noqa: BLE001 - every error becomes a reply
            return _failure(error)

    # ---- login ----
    def _client(self) -> Any:
        """Client logged in with the saved token, created once per batch."""
        if self._garmin is None:
            garmin = self._make()
            garmin.login(self._tokens)
            self._garmin = garmin
        return self._garmin

    def _wait(self) -> None:
        # Garmin blocks clients that go too fast: a pause before every call.
        if self._pause > 0:
            self._sleep(self._pause)

    def _cmd_login(self, cmd: dict[str, Any]) -> dict[str, Any]:
        garmin = self._make(cmd.get("email"), cmd.get("password"), return_on_mfa=True)
        status, state = garmin.login()
        if status == "needs_mfa":
            return {"ok": True, "needsMfa": True, "state": state}
        return self._remember(garmin)

    def _cmd_mfa(self, cmd: dict[str, Any]) -> dict[str, Any]:
        garmin = self._make()
        garmin.resume_login(cmd.get("state"), str(cmd.get("code", "")).strip())
        return self._remember(garmin)

    def _remember(self, garmin: Any) -> dict[str, Any]:
        os.makedirs(self._tokens, mode=0o700, exist_ok=True)
        garmin.client.dump(self._tokens)
        self._garmin = None
        return {"ok": True, "name": self._client().get_full_name() or "compte Garmin"}

    def _cmd_logout(self, cmd: dict[str, Any]) -> dict[str, Any]:
        self._make().logout(self._tokens)
        self._garmin = None
        return {"ok": True}

    # ---- activity ----
    def _cmd_activity(self, cmd: dict[str, Any]) -> dict[str, Any]:
        garmin = self._client()
        existing = self._find(garmin, cmd.get("match") or {})
        if existing is not None:
            return {"ok": True, "activityId": str(existing), "adopted": True}
        self._wait()
        created = garmin.create_manual_activity_from_json(cmd["payload"])
        if not isinstance(created, dict) and hasattr(created, "json"):
            created = created.json()
        activity_id = created.get("activityId") if isinstance(created, dict) else None
        if activity_id is None:
            return {"ok": False, "error": "Garmin n'a pas renvoyé d'identifiant d'activité", "kind": "other"}
        return {"ok": True, "activityId": str(activity_id), "adopted": False}

    def _find(self, garmin: Any, match: dict[str, Any]) -> Any:
        """Activity of the same kind already there at the session time, so as not to create it twice."""
        want = _parse_local(match.get("startLocal"))
        date = match.get("date")
        if want is None or not date:
            return None
        kind = match.get("typeKey") or "strength_training"
        self._wait()
        for activity in garmin.get_activities_by_date(date, date) or []:
            if (activity.get("activityType") or {}).get("typeKey") != kind:
                continue
            start = _parse_local(activity.get("startTimeLocal"))
            if start is not None and abs((start - want).total_seconds()) <= MATCH_SECONDS:
                return activity.get("activityId")
        return None

    # ---- sets ----
    def _cmd_sets(self, cmd: dict[str, Any]) -> dict[str, Any]:
        garmin = self._client()
        activity_id = str(cmd["activityId"])
        payload = {**cmd["payload"], "activityId": int(activity_id)}
        stripped = False
        self._wait()
        try:
            garmin.set_activity_exercise_sets(activity_id, payload)
        except Exception as error:  # noqa: BLE001
            if _kind(error) != "other":
                raise
            # A single unknown exercise name makes the whole batch fail: second try
            # with the category alone, which Garmin always accepts.
            payload = copy.deepcopy(payload)
            for item in payload["exerciseSets"]:
                for exercise in item.get("exercises", []):
                    exercise["name"] = None
            stripped = True
            self._wait()
            garmin.set_activity_exercise_sets(activity_id, payload)
        # Re-read: this is what proves that Garmin kept the sets. It can
        # lag behind the write, hence a few tries.
        expected = sum(1 for item in payload["exerciseSets"] if item.get("setType") == "ACTIVE")
        active = 0
        for _ in range(READ_TRIES):
            self._wait()
            stored = garmin.get_activity_exercise_sets(activity_id) or {}
            active = sum(1 for item in stored.get("exerciseSets") or [] if item.get("setType") == "ACTIVE")
            if active >= expected:
                break
        return {"ok": True, "active": active, "namesStripped": stripped}


def _real_client(email: str | None = None, password: str | None = None, return_on_mfa: bool = False) -> Any:
    from garminconnect import Garmin

    return Garmin(email, password, return_on_mfa=return_on_mfa)


def main() -> None:
    out = sys.stdout
    sys.stdout = sys.stderr  # nothing but the replies may go out on stdout
    tokens = os.environ.get("GARMIN_TOKENS")
    if not tokens:
        raise SystemExit("GARMIN_TOKENS manquant")
    bridge = Bridge(_real_client, tokens, pause=float(os.environ.get("GARMIN_PAUSE", "1")))
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            reply = bridge.handle(json.loads(line))
        except Exception as error:  # noqa: BLE001
            reply = _failure(error)
        out.write(json.dumps(reply) + "\n")
        out.flush()


if __name__ == "__main__":
    main()
