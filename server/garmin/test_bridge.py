"""Tests of the Garmin bridge with a fake client: no network call."""

import os
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(__file__))

from bridge import Bridge  # noqa: E402


class GarminConnectAuthenticationError(Exception):
    pass


class FakeTokens:
    def __init__(self, log):
        self.log = log

    def dump(self, path):
        self.log.append(("dump", path))


class FakeGarmin:
    """Mimics the part of garminconnect.Garmin that the bridge uses."""

    def __init__(self, world, email=None, password=None, return_on_mfa=False):
        self.world = world
        self.email = email
        self.password = password
        self.client = FakeTokens(world.log)

    def login(self, tokenstore=None):
        self.world.log.append(("login", tokenstore, self.email))
        if tokenstore is None and self.world.mfa:
            return "needs_mfa", {"cookies": "abc"}
        if tokenstore is not None and not self.world.tokens_valid:
            raise GarminConnectAuthenticationError("401 token refusé")
        return None, None

    def resume_login(self, state, code):
        self.world.log.append(("resume", state, code))
        return None, None

    def logout(self, tokenstore=None):
        self.world.log.append(("logout", tokenstore))

    def get_full_name(self):
        return "Alex"

    def get_activities_by_date(self, start, end=None, activitytype=None, sortorder=None):
        self.world.log.append(("search", start, end))
        return list(self.world.activities)

    def create_manual_activity_from_json(self, payload):
        self.world.log.append(("create", payload["activityName"]))
        return {"activityId": 555}

    def set_activity_exercise_sets(self, activity_id, payload):
        self.world.log.append(("put", activity_id, payload))
        names = [e["name"] for s in payload["exerciseSets"] for e in s["exercises"]]
        if self.world.reject_names and any(n is not None for n in names):
            raise RuntimeError("400 Invalid Sub-Category Passed")
        if self.world.reject_all:
            raise RuntimeError("403 Forbidden")
        self.world.stored = payload["exerciseSets"]

    def get_activity_exercise_sets(self, activity_id):
        self.world.reads += 1
        if self.world.reads <= self.world.late_reads:
            return {"activityId": activity_id, "exerciseSets": []}
        return {"activityId": activity_id, "exerciseSets": self.world.stored}


class World:
    def __init__(self):
        self.log = []
        self.mfa = False
        self.tokens_valid = True
        self.activities = []
        self.reject_names = False
        self.reject_all = False
        self.stored = None
        self.reads = 0
        self.late_reads = 0

    def make(self, email=None, password=None, return_on_mfa=False):
        return FakeGarmin(self, email, password, return_on_mfa)


def sets_payload():
    return {
        "exerciseSets": [
            {"exercises": [{"category": "PULL_UP", "name": "PULL_UP", "probability": 100}], "setType": "ACTIVE", "repetitionCount": 5},
            {"exercises": [], "setType": "REST"},
            {"exercises": [{"category": "CURL", "name": "DUMBBELL_HAMMER_CURL", "probability": 100}], "setType": "ACTIVE", "repetitionCount": 12},
        ]
    }


class BridgeTest(unittest.TestCase):
    def setUp(self):
        self.world = World()
        self.pauses = []
        self.tokens = tempfile.mkdtemp(prefix="trainerr-jetons-")
        self.addCleanup(shutil.rmtree, self.tokens, True)
        self.bridge = Bridge(self.world.make, self.tokens, pause=1.0, sleep=self.pauses.append)

    def test_connexion_enregistre_le_jeton_et_renvoie_le_nom(self):
        reply = self.bridge.handle({"cmd": "login", "email": "me@example.com", "password": "secret-test"})
        self.assertEqual(reply, {"ok": True, "name": "Alex"})
        self.assertIn(("dump", self.tokens), self.world.log)

    def test_double_authentification_en_deux_temps(self):
        self.world.mfa = True
        first = self.bridge.handle({"cmd": "login", "email": "me@example.com", "password": "secret-test"})
        self.assertEqual(first, {"ok": True, "needsMfa": True, "state": {"cookies": "abc"}})
        self.assertNotIn(("dump", self.tokens), self.world.log)
        done = self.bridge.handle({"cmd": "mfa", "state": first["state"], "code": "123456"})
        self.assertEqual(done, {"ok": True, "name": "Alex"})
        self.assertIn(("resume", {"cookies": "abc"}, "123456"), self.world.log)
        self.assertIn(("dump", self.tokens), self.world.log)

    def test_activite_creee_quand_garmin_n_en_a_pas_a_cette_heure(self):
        self.world.activities = [
            {"activityId": 7, "activityType": {"typeKey": "running"}, "startTimeLocal": "2026-12-02 18:00:00"},
            {"activityId": 8, "activityType": {"typeKey": "strength_training"}, "startTimeLocal": "2026-12-02 07:00:00"},
        ]
        reply = self.bridge.handle({"cmd": "activity", "payload": {"activityName": "Séance C"}, "match": {"date": "2026-12-02", "startLocal": "2026-12-02T18:00:00"}})
        self.assertEqual(reply, {"ok": True, "activityId": "555", "adopted": False})
        self.assertIn(("create", "Séance C"), self.world.log)

    def test_only_an_activity_of_the_asked_kind_is_adopted(self):
        self.world.activities = [
            {"activityId": 9001, "activityType": {"typeKey": "strength_training"}, "startTimeLocal": "2026-12-02 18:00:20"},
            {"activityId": 9002, "activityType": {"typeKey": "pilates"}, "startTimeLocal": "2026-12-02 18:00:30"},
        ]
        match = {"date": "2026-12-02", "startLocal": "2026-12-02T18:00:00", "typeKey": "pilates"}
        reply = self.bridge.handle({"cmd": "activity", "payload": {"activityName": "Pilates"}, "match": match})
        self.assertEqual(reply, {"ok": True, "activityId": "9002", "adopted": True})
        self.world.activities = self.world.activities[:1]
        reply = self.bridge.handle({"cmd": "activity", "payload": {"activityName": "Pilates"}, "match": match})
        self.assertEqual(reply, {"ok": True, "activityId": "555", "adopted": False})

    def test_activite_deja_presente_a_la_meme_heure_est_reprise_sans_doublon(self):
        self.world.activities = [{"activityId": 9001, "activityType": {"typeKey": "strength_training"}, "startTimeLocal": "2026-12-02 18:00:20"}]
        reply = self.bridge.handle({"cmd": "activity", "payload": {"activityName": "Séance C"}, "match": {"date": "2026-12-02", "startLocal": "2026-12-02T18:00:00"}})
        self.assertEqual(reply, {"ok": True, "activityId": "9001", "adopted": True})
        self.assertNotIn("create", [entry[0] for entry in self.world.log])

    def test_series_envoyees_puis_relues(self):
        reply = self.bridge.handle({"cmd": "sets", "activityId": "555", "payload": sets_payload()})
        self.assertEqual(reply, {"ok": True, "active": 2, "namesStripped": False})
        put = [entry for entry in self.world.log if entry[0] == "put"][0]
        self.assertEqual(put[1], "555")
        self.assertEqual(put[2]["activityId"], 555)

    def test_relecture_en_retard_on_relit_avant_de_conclure(self):
        self.world.late_reads = 2
        reply = self.bridge.handle({"cmd": "sets", "activityId": "555", "payload": sets_payload()})
        self.assertEqual(reply, {"ok": True, "active": 2, "namesStripped": False})
        self.assertEqual(self.world.reads, 3)

    def test_relecture_toujours_vide_on_rend_le_compte_reel(self):
        self.world.late_reads = 99
        reply = self.bridge.handle({"cmd": "sets", "activityId": "555", "payload": sets_payload()})
        self.assertEqual(reply["active"], 0)
        self.assertEqual(self.world.reads, 4)

    def test_nom_d_exercice_refuse_les_series_repartent_avec_la_seule_categorie(self):
        self.world.reject_names = True
        reply = self.bridge.handle({"cmd": "sets", "activityId": "555", "payload": sets_payload()})
        self.assertEqual(reply, {"ok": True, "active": 2, "namesStripped": True})
        self.assertEqual([e["name"] for s in self.world.stored for e in s["exercises"]], [None, None])
        self.assertEqual([e["category"] for s in self.world.stored for e in s["exercises"]], ["PULL_UP", "CURL"])

    def test_refus_complet_des_series_remonte_l_erreur(self):
        self.world.reject_all = True
        reply = self.bridge.handle({"cmd": "sets", "activityId": "555", "payload": sets_payload()})
        self.assertEqual(reply["ok"], False)
        self.assertIn("403", reply["error"])
        self.assertEqual(reply["kind"], "other")

    def test_jeton_refuse_est_signale_comme_tel(self):
        self.world.tokens_valid = False
        reply = self.bridge.handle({"cmd": "activity", "payload": {"activityName": "x"}, "match": {"date": "2026-12-02", "startLocal": "2026-12-02T18:00:00"}})
        self.assertEqual(reply["ok"], False)
        self.assertEqual(reply["kind"], "auth")

    def test_une_seule_connexion_par_lot_et_une_pause_avant_chaque_appel(self):
        match = {"date": "2026-12-02", "startLocal": "2026-12-02T18:00:00"}
        self.bridge.handle({"cmd": "activity", "payload": {"activityName": "a"}, "match": match})
        self.bridge.handle({"cmd": "sets", "activityId": "555", "payload": sets_payload()})
        self.assertEqual(len([entry for entry in self.world.log if entry[0] == "login"]), 1)
        self.assertEqual(self.pauses, [1.0, 1.0, 1.0, 1.0])

    def test_deconnexion_efface_le_jeton(self):
        self.assertEqual(self.bridge.handle({"cmd": "logout"}), {"ok": True})
        self.assertIn(("logout", self.tokens), self.world.log)

    def test_commande_inconnue(self):
        self.assertEqual(self.bridge.handle({"cmd": "danse"})["ok"], False)


if __name__ == "__main__":
    unittest.main()
