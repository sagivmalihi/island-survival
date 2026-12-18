#if ISLAND_REVIEW || UNITY_EDITOR
using System.Collections;
using Island.Simulation;
using Island.UI;
using UnityEngine;
using UnityEngine.UIElements;
using TouchPhase = UnityEngine.InputSystem.TouchPhase;

namespace Island
{
    internal sealed partial class ReviewRoute
    {
        IEnumerator LeaveRun()
        {
            yield return Tap("Pause");
            yield return Tap("Leave");
            yield return Tap("Home");
        }

        IEnumerator DoubleTouch()
        {
            game.ReviewDelta = 1f / 30;
            if (game.ScreenPage == Page.Play)
                yield return LeaveRun();
            yield return Tap("Start");
            yield return Tap("World Forest");
            yield return Until(() => game.ScreenPage == Page.Play, 30, "fresh start for repeated jumps");
            Vector2 first = Center("Move"), second = Center("Jump");
            Contact(4, first, TouchPhase.Began);
            yield return null;
            for (int n = 0; n < 3; n++)
            {
                Contact(4, first + Vector2.right * (7 + n), TouchPhase.Moved);
                yield return null;
                yield return Touch(second);
                Require(Me.jumpTick > 0, "repeat jump over a held stick " + n);
                yield return Until(() => Me.jumpTick == 0, 25, "land before next jump");
            }
            Contact(4, first, TouchPhase.Ended);
            yield return null;
        }

        IEnumerator TypeOnPad(string phrase)
        {
            foreach (char ch in phrase)
            {
                if (ch == ' ')
                {
                    yield return Tap("Space");
                    continue;
                }
                int row = System.Array.FindIndex(Hebrew.KeysLayout, line => line.Contains(ch));
                if (row < 0) throw new System.InvalidOperationException("Missing key for " + ch);
                yield return Tap("Key " + row + "-" + Hebrew.KeysLayout[row].IndexOf(ch));
            }
            Require(game.Dialogs.Draft == phrase, "Hebrew keys matched the requested change");
            yield return Tap("Done");
        }

        IEnumerator AlbumRemoval()
        {
            if (game.ScreenPage == Page.Play) yield return LeaveRun();
            var saved = new Design[6];
            for (int i = 0; i < saved.Length; i++)
            {
                yield return Tap("Create");
                game.Studio.Propose(Hebrew.Ideas[i]);
                saved[i] = game.Studio.Preview;
                yield return Tap("Use design");
            }
            yield return Tap("Create");
            yield return Tap("Saved 2");
            Require(game.Studio.Preview.Equals(saved[3]), "third portrait from the right");
            yield return Take("album-full");
            yield return Tap("Delete from album");
            yield return Take("album-pick");
            yield return Tap("Remove saved 2");
            yield return Take("album-confirm");
            yield return Tap("Keep character");
            yield return Tap("Cancel album");
            Require(game.ScreenPage == Page.Studio && game.Studio.Preview.Equals(saved[3]) &&
                Root.Q("Saved 5") != null, "cancel keeps the draft and all six portraits");
            yield return Tap("Delete from album");
            yield return Tap("Remove saved 2");
            yield return Tap("Confirm delete");
            Require(game.ScreenPage == Page.Studio && !game.Studio.Preview.Valid &&
                Root.Q("Saved 5") == null && Me.design.Equals(saved[5]), "remove an older design without changing the active one");
            yield return Tap("Saved 2");
            Require(game.Studio.Preview.Equals(saved[2]), "portrait and design still match after removal");
            yield return Tap("Close studio");
            yield return Tap("Costume");
            yield return Take("album-cast");
            yield return Tap("Delete from cast");
            yield return Tap("Remove saved 0");
            yield return Tap("Confirm delete");
            Require(game.ScreenPage == Page.Cast && Me.design.Equals(saved[4]) && game.Home.HasCustom,
                "deleting active design selects the next saved one");
            for (int i = 3; i >= 0; i--)
            {
                yield return Tap("Delete from cast");
                if (i == 0) yield return Take("album-last");
                yield return Tap("Remove saved " + i);
                yield return Tap("Confirm delete");
            }
            Require(!game.Home.HasCustom && !Me.design.Valid && game.Home.Selected == Outfit.Dragon &&
                Root.Q("Delete from cast") == null && Root.Q("My design") == null, "empty album leaves built-in characters");
            yield return Tap("Close");
            yield return Tap("Create");
            Require(Root.Q("Saved 0") == null && Root.Q("Delete from album") == null, "studio reopens with no stale designs");
            yield return Tap("Close studio");
        }

        IEnumerator Journeys()
        {
            game.ReviewDelta = 1f / 30;
            if (game.ScreenPage == Page.Play)
                yield return LeaveRun();
            yield return Tap("Costume");
            Require(game.ScreenPage == Page.Cast, "open costume grid");
            yield return Take("33-cast");
            yield return Tap("Cast Penguin");
            Require(game.Home.Selected == Outfit.Penguin && game.ScreenPage == Page.Home, "select penguin");
            yield return Tap("Costume");
            yield return Tap("Cast Unicorn");
            Require(game.Home.Selected == Outfit.Unicorn && game.ScreenPage == Page.Home, "select unicorn");
            yield return Tap("Create");
            Require(game.ScreenPage == Page.Studio, "open design studio");
            yield return Take("34-studio");
            yield return Tap("Use design");
            Require(game.ScreenPage == Page.Studio, "no empty design saved");
            yield return Tap("Description");
            var field = game.Studio.field;
            Require(field.focusController.focusedElement == field ||
                field.Contains(field.focusController.focusedElement as VisualElement), "description field takes focus");
            // UI Toolkit gets text from its focus owner, not the action bindings.
            const string phrase = "blue wolf in a gold crown";
            foreach (char c in phrase)
            {
                using var key = KeyDownEvent.GetPooled(c, KeyCode.None, EventModifiers.None);
                field.focusController.focusedElement.SendEvent(key);
                yield return null;
            }
            for (int i = 0; i < 12; i++) yield return null;
            yield return Take("34b-typing");
            Require(field.languageDirection == LanguageDirection.LTR, "English typing starts on the left");
            Require(field.value == phrase && game.Studio.Preview.body == Outfit.Wolf &&
                game.Studio.Preview.hat == Hat.Crown, "live typed prompt updates the actor");
            yield return Tap("Close studio");
            Require(game.Home.Selected == Outfit.Unicorn && field.value.Length == 0, "cancel discards draft and preserves selection");
            yield return Tap("Create");
            yield return Tap("Prompt keyboard");
            foreach (string key in new[] { "2-6", "3-7", "1-4", "2-7" })
                yield return Tap("Key " + key);
            Require(game.Dialogs.Draft == "חתול", "create from Hebrew keys");
            yield return Take("35-keyboard");
            yield return Tap("Done");
            Require(field.languageDirection == LanguageDirection.RTL, "Hebrew typing returns to the right");
            Require(game.Studio.Preview.Valid && game.Studio.Preview.body == Outfit.Cat, "Hebrew design recognized");
            yield return Tap("Prompt keyboard");
            for (int i = 0; i < 4; i++) yield return Tap("Erase");
            yield return TypeOnPad("קפיברה");
            Require(game.Studio.Preview.body == Outfit.Capybara && game.Studio.Preview.hat == Hat.Tangerine,
                "make a capybara on the Hebrew keyboard");
            for (int i = 0; i < 16; i++) yield return null;
            yield return Take("35b-capybara");
            yield return Tap("Idea 0");
            var candidate = game.Studio.Preview;
            Require(candidate.back == Back.Butterfly && candidate.hat == Hat.Crown, "fresh wings and crown");
            yield return Tap("Variant");
            Require(!game.Studio.Preview.Equals(candidate) && game.Studio.Preview.coat == candidate.coat, "variant retains requested color");
            yield return Tap("Idea 0");
            for (int i = 0; i < 15; i++) yield return null;
            yield return Take("36-design");
            yield return TestDrawing();
            candidate = game.Studio.Preview;
            yield return Tap("Use design");
            Require(game.Home.Selected == Outfit.Custom && game.Home.HasCustom &&
                game.Studio.field.value.Length == 0, "keep design without its prompt");
            yield return Tap("Create");
            yield return Tap("More ideas");
            yield return Tap("Idea 2");
            yield return Tap("Use design");
            yield return Tap("Create");
            yield return Tap("Saved 1");
            Require(game.Studio.Preview.Equals(candidate), "restore a recent design");
            yield return Take("36b-album");
            yield return Tap("Prompt keyboard");
            yield return TypeOnPad("גלימה אדומה בלי כתר");
            var changed = game.Studio.Preview;
            Require(changed.body == candidate.body && changed.coat == candidate.coat && changed.hat == Hat.None &&
                changed.back == Back.Cape && changed.backColor == 0xe33856, "revise an album design from the Hebrew keyboard");
            Require(game.Studio.Original.Equals(candidate), "editing keeps the saved version intact");
            Require(changed.antennae == candidate.antennae && changed.tailLight == TailLight.Middle &&
                changed.tailCount == 3, "typed edits keep drawn anatomy");
            Require(string.IsNullOrEmpty(game.Dialogs.Draft), "closing the Hebrew keyboard discards its text");
            for (int i = 0; i < 12; i++) yield return null;
            yield return Take("36c-changed");
            yield return Tap("Saved 1");
            Require(game.Studio.Preview.Equals(candidate), "reload the original after a revision");
            yield return Tap("Use design");
            yield return Tap("Start");
            yield return Take("37-worlds");
            yield return Tap("Close");
            Require(game.ScreenPage == Page.Home && game.Home.Selected == Outfit.Custom, "back from destinations keeps character");
            yield return Tap("Start");
            yield return Destination(Realm.Reef, candidate, "38");
            yield return Tap("Start");
            yield return Destination(Realm.City, candidate, "39");
            yield return Tap("Start");
            yield return Tap("World Forest");
            yield return Until(() => game.ScreenPage == Page.Play, 30, "return to forest");
            Require(Me.outfit == Outfit.Custom && Me.design.Equals(candidate) && State.realm == Realm.Forest &&
                game.View.water != null && game.View.water.HasPanoramas, "restore forest with custom outfit");
            yield return Take("40-back");
        }

        IEnumerator TestDrawing()
        {
            var studio = game.Studio;
            var initial = studio.Preview;
            yield return Tap("Draw antennae");
            Require(studio.Drawing, "open drawing pad");
            yield return Take("36d-ink");
            yield return Tap("Curl example");
            Require(studio.Preview.HasAntennae, "live example");
            yield return Tap("Cancel sketch");
            Require(!studio.Drawing && studio.Preview.Equals(initial), "cancel keeps the draft intact");
            yield return Tap("Draw antennae");
            var surface = Root.Q<VisualElement>("Ink");
            Vector2 ToScreen(Vector2 p) => Device(surface.LocalToWorld(p));
            var center = new Vector2(302, 195);
            int pen = ++id;
            Contact(pen, ToScreen(center), TouchPhase.Began);
            yield return null;
            yield return null;
            Vector2 tip = center;
            for (int k = 1; k <= 32; k++)
            {
                float t = k / 32f;
                const float tau = 2 * Mathf.PI;
                tip = center + new Vector2(77 * t + 91 * Mathf.Pow(Mathf.Sin(t * Mathf.PI), 2),
                    -131 * t - 61 * Mathf.Sin(t * tau));
                Contact(pen, ToScreen(tip), TouchPhase.Moved);
                yield return null;
            }
            Require(studio.Preview.HasAntennae && studio.Preview.antennae != Sketch.Curl, "preview follows the finger before release");
            Contact(pen, ToScreen(tip), TouchPhase.Ended);
            for (int i = 0; i < 4; i++) yield return null;
            var line = studio.Preview.antennae;
            yield return Take("36e-drawn");
            yield return Tap("Erase stroke");
            Require(!studio.Preview.HasAntennae, "remove both feelers");
            yield return Tap("Undo stroke");
            Require(studio.Preview.antennae == line, "undo restores the stroke");
            yield return Tap("Tails 3");
            yield return Tap("Lights 1");
            Require(studio.Preview.tailCount == 3 && studio.Preview.tailLight == TailLight.Middle, "select middle jump light");
            yield return Tap("Try jump");
            yield return Until(() => studio.JumpTick > 8, 23, "jump on turntable");
            yield return Take("36f-lights");
            yield return Until(() => studio.JumpTick == 0, 30, "land on turntable");
            yield return Tap("Turn design");
            yield return Tap("Apply sketch");
            Require(!studio.Drawing && studio.Preview.antennae == line, "accept the drawing");
            using var album = new LocalProfile(true);
            album.Keep(studio.Preview);
            using var fresh = new LocalProfile(true);
            fresh.RestoreDesigns(album.EncodeDesigns());
            Require(fresh.Latest.Equals(studio.Preview), "drawn design survives an album round trip");
            yield return Take("36g-ready");
        }

        IEnumerator Destination(Realm realm, Design design, string prefix)
        {
            var loading = System.Diagnostics.Stopwatch.StartNew();
            yield return Tap("World " + realm);
            yield return Until(() => game.ScreenPage == Page.Play, 30, "enter " + realm);
            yield return new WaitForEndOfFrame();
            Debug.Log($"ISLAND_ARRIVAL {realm} {loading.Elapsed.TotalMilliseconds:F0}ms");
            yield return null;
            Require(State.realm == realm && game.View.Realm == realm && game.View.water == null, "matching geometry in " + realm);
            Require(Me.outfit == Outfit.Custom && Me.design.Equals(design) && Me.coins == 0 && Me.lives == Rules.Lives,
                "new run keeps character in " + realm);
            var actor = game.View.actors[0];
            Require(actor.Costume == Outfit.Custom, "skin applied at spawn");
            yield return Take(prefix + "-play");
            var move = Center("Move") + Vector2.up * (Screen.height / Root.layout.height * 61);
            var action = Center("Attack");
            Contact(14, move, TouchPhase.Began);
            yield return Until(() => Me.coins > 0, 65, "first coin in " + realm);
            yield return Tap("Jump");
            yield return Until(() => Me.Elevation > 1.18f, 20, "jump in " + realm);
            yield return Take(prefix + "-jump");
            Contact(15, action, TouchPhase.Began);
            yield return Until(() => Me.knockouts == 1, 260, "first encounter in " + realm);
            Contact(15, action, TouchPhase.Ended);
            yield return Until(() => Me.hasTeleport, 155, "collect crystal in " + realm);
            Contact(14, move, TouchPhase.Ended);
            yield return null;
            yield return null;
            yield return Tap("Minimap");
            Require(game.ScreenPage == Page.Map, "world map available in " + realm);
            yield return Take(prefix + "-map");
            Point destination = default;
            foreach (var pickup in State.pickups)
                if (pickup.kind == PickupKind.Hammer)
                    destination = pickup.at;
            yield return MapTap(destination);
            yield return Until(() => Me.teleportCooldown > 0, 12, "travel to find in " + realm);
            Require((Me.position - destination).Length < .25f && Me.hasHammer, "destination and marker agree in " + realm);
            yield return Take(prefix + "-found");
            yield return Tap("Wardrobe");
            Require(Me.outfit == Outfit.Dragon && actor.Costume == Outfit.Dragon && actor.skin.sharedMaterial.GetFloat("_Pattern") == 0, "remove custom look while moving between worlds");
            yield return LeaveRun();
            yield return Tap("Costume");
            yield return Tap("My design");
            Require(game.Home.Selected == Outfit.Custom, "recall design through gallery");
        }
    }
}
#endif
