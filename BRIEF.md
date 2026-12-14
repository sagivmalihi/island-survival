# לשרוד באי — Island Survival

A 3D survival game designed by Arielle (8, 3rd grade) and her dad Sagiv. Brief given by voice
in Hebrew on 2026-12-14, then clarified. This file is the source of truth for what the game is;
when it and the code disagree, ask before changing either.

## The flow

1. **Selfie.** The player takes a photo with the device camera (iPad, phone or computer), and
   picks a name for the character.
2. **Outfit.** The player dresses the character. People: a dress, pants and a shirt, a knight
   outfit. Animals: wolf, cat, dragon, unicorn. Invent more of both.
   - Animals only look different. They have no special powers (no flying dragon).
   - The selfie is **not** put on the character. It shows in a circle next to the character's
     head, with the name, like a player badge. Its job is to show who is a real player and who
     is a computer character, so NPCs get a clearly different badge.
3. **Start** button, then **pick a world**:
   - **Nature:** a forest, trees around you, grass and earth.
   - **Underwater:** you are under the sea.
   - **Abandoned city:** ruined, deserted buildings.
4. **Play.** You are in the world you picked.
   - 3D, third person: the camera is behind the character, you see their back.
   - A map of the whole playable area in a top corner of the screen.

## The game

- **Survival, with no winning.** It never ends by itself; you play until you are out of lives.
- **Fight the others.** Everyone you meet is an opponent. Beat someone and you get their weapon.
- **Weapons:** the sword (everyone starts with it), bow and arrow, rifle, bazooka. Invent more.
  Weapons differ in strength; the numbers in the original voice brief were dropped, so balance
  them yourself.
- **Teleport:** a special item you find in the world. Once you have it, tap a point on the map
  and you are sent there.
- **Coins:** scattered around the world, and every knock-out gives coins straight into your
  pocket. Coins buy things in a shop: buying back a life, weapons, outfits.
- **Lives:** 3. Lose them all and you are back at the home screen and start from zero: no coins,
  no knock-outs, no weapons. (Whether bought outfits survive a game over is your call; write
  down what you chose.)

## Decided with Sagiv and Arielle

- **Opponents are computer characters (NPCs) for now. Multiplayer is coming soon, so plan the
  architecture for it from the start:** keep the simulation (state, rules, combat, NPC logic)
  apart from rendering and input, drive every character, human or NPC, through the same
  input/intent interface, and keep game state serializable, so a server or peer can own the
  simulation later without a rewrite.
- **Separate game** from the previous one, הגיע הזמן לעצב (`sagivmalihi/arielle-dressup`,
  dressup.magicvessel.com), but built the same way: a web app in **Hebrew, RTL**, made for an
  **iPad in landscape** first, then a laptop, then a phone. No App Store, no Unreal: it runs in
  the browser.
- **Cartoon knock-outs:** a poof, no blood. The wording in the UI can say "להרוג" the way
  Arielle does, but nothing gory on screen.
- **The selfie never leaves the device.** Store it locally only. Never commit a real face to
  the repo (tests use a generated placeholder). When multiplayer arrives, sharing it is a
  decision for Sagiv, not a default.
- **Controls:** a touch joystick and buttons on iPad and phone, keyboard and mouse on a laptop.
- **Hosting:** public repo, GitHub Pages, on a `magicvessel.com` subdomain like the other games.

Improvements come after the first version is ready; Arielle will play it and say what to change.
