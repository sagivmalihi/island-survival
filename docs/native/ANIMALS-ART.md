# Art direction for the four-legged animals

Read this with [ANIMALS-CONTRACT.md](ANIMALS-CONTRACT.md) and [ANIMALS.md](ANIMALS.md).

## Who it is for and what changed

The game is for an 8-year-old. The first cast were mascots: plush animals that stood upright in
scarves and medals. After playing, Sagiv asked for animals that are "less anthropomorphic / more
realistic, e.g. wolves can run on all fours". So the animals became animals: four legs, animal
anatomy, real gaits, no clothes. They may not lose charm, colour, craft or presence on the way.
A first, naturalistic grey wolf did: beside the old dragon it was small, pale, thin and plain.
The wolf that replaced it is the reference for the family.

![The nine four-legged animals standing in the forest](animals/cast.webp)

The nine as they stand in the game: dragon, fox, cat, unicorn, wolf, axolotl, bunny, panda and
capybara. Below, the dragon trots (top row), gallops and leaps with its wings spread.

![The dragon trotting, galloping and leaping, seen from the side](animals/dragon-moves.webp)

The picker's card of an animal is a close-up of its face:

![The twelve picker cards](animals/cards.webp)

Where it started:

| The old upright dragon and the four-legged wolf, same camera                                     | The wolf close up, bare and dressed                                                      |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| ![The dragon and the wolf from the play camera and from the front](animals/dragon-and-wolf.webp) | ![The wolf from the front, in a crown and cape, and with wings](animals/wolf-close.webp) |

## The look: a young animal from an animated film

Anatomy and movement are real. Proportions are those of a cub, pup, kit or foal:

- Head large: head length about 30-35% of nose-to-rump, skull wide, muzzle shorter and thicker than
  an adult's. Ears big.
- Eyes large and glossy: each eye's visible height about 30% of the head's height at the eye line,
  set so both show from the front three-quarter and one shows fully from the side. Coloured iris
  with a lighter lower crescent, large pupil, two catchlights, a dark upper lash line, a small brow.
  A hint of a smile at the mouth corner. No human expressions, no blush discs on the predators
  (a soft blush is fine on the pastel animals: unicorn, bunny, axolotl).
- Body chunky: deep chest, round belly line, thick legs (a foreleg is never thinner than 0.10 m
  across), big paws, fluffy tail carried where the camera behind can see it.
- Fluff as shape: cheek ruffs, a chest ruff, feathering at elbows and haunches, a tufted tail. A
  smooth capsule with a colour gradient is not fur.

## Presence (size)

The camera follows from behind and above, so the rear and the back are what the child mostly sees.
Match the dragon's screen mass:

- widest part of the body (shoulders, haunches or cheeks) at least 0.48 m across; small species too;
- top of head 0.95-1.4 m for the "big" species (wolf, unicorn pony, panda, dragon), 0.8-1.1 m for
  fox, cat, capybara, bunny; the axolotl is low (0.55-0.7 m) but wide (0.6 m+) and long;
- nose to rump 0.9-1.45 m (the tail comes on top of that). The collision body is a 0.45 m radius
  disc and maze lanes are 2.8 m wide, so do not go longer.

## Colour and surface

- Each animal keeps the palette and markings a child already knows from its card
  (`native/IslandSurvival/Assets/Island/Resources/UI/Cast/`) and from its old generator (`git show main:docs/native/<file>.js`, palettes
  at the top): the wolf is blue-grey with a cream-white bib and muzzle, navy points and amber eyes,
  not a neutral grey. Fox: orange, cream chest, dark socks, pale tail tip. Cat: orange tabby with
  stripes, green eyes. Unicorn: white-lilac pony, pastel rainbow mane and tail, gold horn, purple
  eyes. Panda: black and cream. Capybara: warm brown. Bunny: lilac-pink, long ears. Dragon: bright
  green, cream belly plates, orange spines, purple wings, horns. Axolotl: pink, red feathery gills,
  blue eyes.
- The game's lighting lifts and washes out mid-tones: a mid grey comes out silver. Choose colours
  as saturated as the old palettes. Shade with colour (darker AND more saturated on the back and in
  creases), never with grey.
- Use the same surface finishes the old cast uses so the game's shader draws the detail: the fur
  finish on every coat region (scales on the dragon), plain on eyes, nose, claws, horn (gold where
  the old one was gold). Keep the UV regions of the contract exactly, so the studio can still
  recolour coat, belly, trim and eyes and lay patterns on the coat.
- Markings carry the read from behind: a darker stripe or saddle along the spine, pale underside of
  the tail, coloured ear backs with a pale rim, socks, a tail tip.

## Limbs grow out of the body

The shoulder and the haunch are wide, flat muscle masses that fair into the torso (same colour and
shading at the join, no visible capsule end, no ring where the leg tube enters).

## Movement

Walk speed is 4.5 m/s, sprint 7.2 m/s. Wolf, fox, cat, unicorn: trot, then gallop. Panda and
capybara: a rolling amble, then a bounding gallop. Bunny: hops (both hind feet together), longer
bounds at sprint. Axolotl: a sprawling walk with the body and tail snaking side to side; in water
it swims with its tail. Dragon: trot with wings folded, gallop with wings half open, leap with wings
spread. Idle is alive: breathing, an ear flick, a slow tail sway, a look to the side. No foot
slides at the authored speed.

## How it is judged

By pictures, in this order: the game camera from behind (does it read, is it big enough), the
front three-quarter (is it lovable), the side strips of each clip (is the gait right, do the feet
hold), the sockets picture (hat, glasses, pack, wings and tail sit right). Then in the real game:
`Touch Review -islandGaits <folder> [-islandBody Wolf]` photographs a body idling, trotting,
galloping, leaping, from the play camera, armed, dressed and swimming.
