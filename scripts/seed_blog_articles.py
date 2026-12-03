#!/usr/bin/env python3
"""Seed Kavten blog guides.

Writes the SVG illustrations to backend/uploads/media/blog/ and prints SQL that
upserts the articles by slug. Usage:

  python3 scripts/seed_blog_articles.py | docker exec -i kavten_mysql sh -c \
    'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"'
"""
import binascii, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SVG_DIR = ROOT / 'backend' / 'uploads' / 'media' / 'blog'
IMG = '/uploads/media/blog'
M = '/uploads/media'

INK, RED, YEL, BLUE, BG, MUTED = '#1f1b18', '#d11b2b', '#f5c400', '#1d5fd1', '#f7f3ec', '#6b6259'
FONT = "font-family='Arial, Helvetica, sans-serif'"


def svg(body, title):
    return (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 675' width='1200' height='675' role='img' aria-label='{title}'>"
            f"<rect width='1200' height='675' fill='{BG}'/>"
            f"<text x='60' y='78' {FONT} font-size='40' font-weight='700' fill='{INK}'>{title}</text>"
            f"<rect x='60' y='96' width='120' height='6' fill='{RED}'/>"
            f"{body}"
            f"<text x='1140' y='648' {FONT} font-size='20' fill='{MUTED}' text-anchor='end'>kavten.com</text></svg>")


def box(x, y, w, h, head, lines, color=INK, fill='#ffffff'):
    out = [f"<rect x='{x}' y='{y}' width='{w}' height='{h}' rx='18' fill='{fill}' stroke='{color}' stroke-width='4'/>",
           f"<text x='{x+24}' y='{y+46}' {FONT} font-size='28' font-weight='700' fill='{color}'>{head}</text>"]
    for i, line in enumerate(lines):
        out.append(f"<text x='{x+24}' y='{y+86+i*32}' {FONT} font-size='22' fill='{INK}'>{line}</text>")
    return ''.join(out)


ARROW = f"<defs><marker id='a' markerWidth='12' markerHeight='12' refX='10' refY='6' orient='auto'><path d='M0,0 L12,6 L0,12 z' fill='{INK}'/></marker></defs>"


def arrow(x1, y1, x2, y2):
    return f"<line x1='{x1}' y1='{y1}' x2='{x2}' y2='{y2}' stroke='{INK}' stroke-width='5' marker-end='url(#a)'/>"


SVGS = {
    'stirling-cycle.svg': svg(ARROW
        + box(60, 140, 500, 200, '1. Heating', ['Displacer moves the trapped air', 'to the hot end, where it', 'picks up heat.'], RED)
        + box(640, 140, 500, 200, '2. Expansion', ['Warm air expands and pushes', 'the power piston, turning', 'the flywheel.'], RED)
        + box(640, 410, 500, 200, '3. Cooling', ['Displacer moves the air to the', 'cold end, where it gives up', 'heat and shrinks.'], BLUE)
        + box(60, 410, 500, 200, '4. Compression', ['Flywheel momentum compresses', 'the cool air - easier than the', 'expansion, so net work is left.'], BLUE)
        + arrow(565, 240, 632, 240) + arrow(890, 345, 890, 402) + arrow(635, 510, 568, 510) + arrow(310, 405, 310, 348)
        + f"<text x='600' y='385' {FONT} font-size='22' font-weight='700' fill='{MUTED}' text-anchor='middle'>Same sealed air, used again and again</text>",
        'The Stirling cycle in four steps'),

    'model-engine-types.svg': svg(
        box(60, 140, 255, 470, 'Stirling', ['Heat: spirit lamp', 'or hot cup', 'Noise: very low', 'Skill: beginner', 'Indoors: yes', 'Fuel cost: tiny'], RED)
        + box(335, 140, 255, 470, 'Live steam', ['Heat: tablets,', 'spirit or gas', 'Noise: low', 'Skill: beginner+', 'Indoors: yes,', 'with care'], INK)
        + box(610, 140, 255, 470, 'Electric kit', ['Power: battery', 'or USB motor', 'Noise: very low', 'Skill: build', 'patience', 'Indoors: yes'], BLUE)
        + box(885, 140, 255, 470, 'Gas & nitro', ['Fuel: gasoline+oil', 'or glow fuel', 'Noise: loud', 'Skill: intermediate', 'Indoors: no -', 'outdoors only'], RED),
        'Which kind of model engine fits you?'),

    'first-start-flow.svg': svg(ARROW
        + ''.join(box(60 + (i % 3) * 375, 140 + (i // 3) * 250, 330, 190, h, l, RED if i in (0, 5) else INK)
                  for i, (h, l) in enumerate([
                      ('1. Safety', ['Outdoors, eye and ear', 'protection, extinguisher']),
                      ('2. Fuel & spark', ['Correct fuel mix, charged', 'ignition / glow battery']),
                      ('3. Prime', ['Factory needle setting,', 'fuel reaches carburettor']),
                      ('4. Start', ['Starter in 2-3 second', 'bursts - never flood it']),
                      ('5. Break in', ['Run rich, several tanks,', 'vary the throttle, cool']),
                      ('6. Tune', ['Lean the needle 1/8 turn', 'at a time, listen']),
                  ]))
        + arrow(395, 235, 430, 235) + arrow(770, 235, 805, 235) + arrow(970, 335, 970, 385)
        + arrow(805, 485, 770, 485) + arrow(430, 485, 395, 485),
        'Gas & nitro engine: first start in six steps'),

    'steam-engine-flow.svg': svg(ARROW
        + f"<rect x='90' y='250' width='300' height='190' rx='90' fill='#ffffff' stroke='{INK}' stroke-width='5'/>"
        + f"<rect x='110' y='320' width='260' height='100' rx='40' fill='#cfe0fb'/>"
        + f"<text x='240' y='300' {FONT} font-size='26' font-weight='700' fill='{INK}' text-anchor='middle'>Boiler</text>"
        + f"<text x='240' y='378' {FONT} font-size='20' fill='{INK}' text-anchor='middle'>distilled water</text>"
        + ''.join(f"<path d='M{x},520 q15,-35 0,-60 q-15,-25 0,-50' fill='none' stroke='{RED}' stroke-width='6'/>" for x in (170, 240, 310))
        + f"<text x='240' y='565' {FONT} font-size='22' font-weight='700' fill='{RED}' text-anchor='middle'>Burner / fuel tablets</text>"
        + f"<rect x='225' y='200' width='30' height='50' fill='{INK}'/><text x='240' y='185' {FONT} font-size='20' fill='{INK}' text-anchor='middle'>Safety valve + gauge</text>"
        + f"<path d='M255,215 H560' stroke='{INK}' stroke-width='10' fill='none'/>"
        + box(560, 160, 250, 150, 'Cylinder', ['Steam pushes the', 'piston back and forth'])
        + f"<circle cx='980' cy='320' r='120' fill='#ffffff' stroke='{INK}' stroke-width='8'/><circle cx='980' cy='320' r='18' fill='{INK}'/>"
        + f"<text x='980' y='485' {FONT} font-size='26' font-weight='700' fill='{INK}' text-anchor='middle'>Flywheel</text>"
        + arrow(810, 235, 860, 275)
        + f"<path d='M685,310 V430 H860' stroke='{MUTED}' stroke-width='6' fill='none' stroke-dasharray='12 8'/>"
        + f"<text x='700' y='470' {FONT} font-size='20' fill='{MUTED}'>Exhaust steam + condensate</text>",
        'How a live steam engine model works'),

    'metal-kit-tools.svg': svg(
        ''.join(box(60 + (i % 3) * 375, 140 + (i // 3) * 250, 330, 200, h, l, c)
                for i, (h, l, c) in enumerate([
                    ('Flush cutters', ['Clean cuts from the', 'metal sheet, no burrs'], RED),
                    ('Needle-nose pliers', ['Fold and twist tabs', 'precisely'], INK),
                    ('Fine tweezers', ['Place tiny screws,', 'nuts and gears'], INK),
                    ('Needle files', ['Remove burrs so parts', 'slide and turn freely'], INK),
                    ('Precision drivers', ['Hex and Phillips bits', 'for machined kits'], INK),
                    ('Parts tray', ['Magnetic or divided -', 'sort before you build'], RED),
                ])),
        'Tools that make metal kits easier'),

    'v8-layout.svg': svg(
        f"<g transform='translate(330,560)'>"
        + ''.join(f"<g transform='rotate({a})'>" + ''.join(f"<rect x='{-35}' y='{-130 - k*0}' width='70' height='0'/>" for k in range(1)) + "</g>" for a in (-45, 45))
        + f"<g transform='rotate(-45)'><rect x='-60' y='-360' width='120' height='300' rx='14' fill='#ffffff' stroke='{INK}' stroke-width='5'/>"
        + ''.join(f"<rect x='-40' y='{-345 + k*72}' width='80' height='58' rx='8' fill='{RED}' opacity='0.85'/>" for k in range(4)) + "</g>"
        + f"<g transform='rotate(45)'><rect x='-60' y='-360' width='120' height='300' rx='14' fill='#ffffff' stroke='{INK}' stroke-width='5'/>"
        + ''.join(f"<rect x='-40' y='{-345 + k*72}' width='80' height='58' rx='8' fill='{BLUE}' opacity='0.85'/>" for k in range(4)) + "</g>"
        + f"<circle r='48' fill='{INK}'/><text y='90' {FONT} font-size='22' fill='{INK}' text-anchor='middle'>Crankshaft</text>"
        + f"<text x='-210' y='-330' {FONT} font-size='22' font-weight='700' fill='{RED}' text-anchor='middle'>Bank A</text>"
        + f"<text x='210' y='-330' {FONT} font-size='22' font-weight='700' fill='{BLUE}' text-anchor='middle'>Bank B</text>"
        + f"<text y='-200' {FONT} font-size='26' font-weight='700' fill='{INK}' text-anchor='middle'>90 deg</text></g>"
        + box(680, 140, 460, 470, 'Compare before buying', [
            'Displacement (cc)', 'Valvetrain: OHV or DOHC', 'Cooling: air or water',
            'Starting: hand, starter kit', 'or built-in electric', 'Ignition battery & charger',
            'Kit or assembled', 'Spare parts available', 'Noise and run location', 'Stand / mount included'], RED),
        'V8 model engine: layout and checklist'),
}


def a(slug, title, meta_title, meta_desc, summary, featured, images, keywords, body):
    return dict(slug=slug, title=title, meta_title=meta_title, meta_description=meta_desc, summary=summary,
                featured_image=featured, image_urls=images, meta_keywords=keywords, content=body.strip() + '\n')


ARTICLES = [
a('how-stirling-engine-works-choosing-first-kit',
  'How a Stirling Engine Works (and How to Choose Your First One)',
  'How a Stirling Engine Works & Choosing Your First',
  'The Stirling cycle explained in four simple steps, alpha vs beta vs gamma layouts, hot-air vs low-temperature models, and how to get your first engine running.',
  'A plain-English guide to the Stirling cycle, the three engine layouts, hot-air versus low-temperature (LTD) models, and practical tips for starting and caring for a desktop Stirling engine.',
  f'{M}/d864e57a19efd520de5b89049f6ad02397ebbcfb787742840eac970e6de116d5.jpg',
  [f'{IMG}/stirling-cycle.svg', f'{M}/d864e57a19efd520de5b89049f6ad02397ebbcfb787742840eac970e6de116d5.jpg'],
  'how a stirling engine works, stirling engine kit, LTD stirling engine, alpha beta gamma stirling, hot air engine',
  f'''
**Short answer:** a Stirling engine is a sealed hot-air engine. Heat on one side makes the trapped air expand and push a piston; the other side cools the air so it shrinks again. A flywheel carries the engine through the cycle, so as long as one side stays warmer than the other it keeps turning - quietly, with no exhaust and no explosions.

![The four steps of the Stirling cycle: heating, expansion, cooling and compression]({IMG}/stirling-cycle.svg)

## The four steps of the Stirling cycle

1. **Heating** - the displacer pushes the trapped air to the hot end, where it picks up heat.
2. **Expansion** - the warm air expands and drives the power piston, which turns the flywheel.
3. **Cooling** - the displacer moves the air to the cold end, where it gives up heat.
4. **Compression** - the flywheel's momentum pushes the piston back and compresses the now-cooler air. That takes less effort than the expansion produced, and the difference is the engine's net power.

Because the same air is used over and over and the heat is applied from outside the cylinder, the Stirling engine is an *external combustion* engine. That is why a desktop model can run on a small spirit lamp, a cup of coffee, or even the warmth of your hand.

## Alpha, beta and gamma: the three layouts

- **Alpha type** - two power pistons in separate hot and cold cylinders, usually linked 90 degrees apart. Lively and powerful for its size; see the [ENJOMOR Alpha Balance Beam engine](/products/stirling-engine-enjomor-alpha-balance-beam-dual-cylinder-dual-piston-air).
- **Beta type** - the displacer and power piston share one cylinder. Compact, and the most common layout for spirit-lamp hot-air kits.
- **Gamma type** - the displacer and power piston sit in separate cylinders. It suits a large, flat displacer, which is why most low temperature difference (LTD) engines use it.

## Hot-air or low-temperature (LTD)?

**Hot-air engines** use a small alcohol lamp under a glass or metal hot cylinder. They start within a minute or so, run fast and make a pleasant ticking sound. Good first choices are the [RETROL & OKMO Mini Stirling engine](/products/stirling-engine-retrol-okmo-mini-air-external-combustion) and the [ENJOMOR Robinson](/products/stirling-engine-enjomor-robinson-mini-air-external-combustion-stem-rtr).

**LTD engines** have a wide, flat body and turn slowly on a small temperature difference. Set one on a cup of hot water or coffee - or on ice to make it run the other way. They are silent desk pieces and great classroom demonstrations. Browse the [Low Temperature Stirling collection](/categories/stirling-engines/low-temperature-stirling) or start with the [ENJOMOR LTD coffee engine](/products/stirling-engine-enjomor-metal-low-temperature-difference-ltd-coffee-gear).

![ENJOMOR alpha-type dual-cylinder Stirling engine on a wooden base]({M}/d864e57a19efd520de5b89049f6ad02397ebbcfb787742840eac970e6de116d5.jpg)

## How to choose your first Stirling engine

- **A gift or first engine:** a single-cylinder hot-air model that is ready to run. See [Single Cylinder Stirling engines](/categories/stirling-engines/single-cylinder-stirling).
- **A silent desk display:** an LTD "coffee cup" engine - no flame needed.
- **A show piece:** a multi-cylinder engine such as the [ENJOMOR Metal Twin Flywheel](/products/stirling-engine-enjomor-metal-twin-flywheel-stainless-steel), or a model that drives a small generator and LED. See [Multi-Cylinder Stirling](/categories/stirling-engines/multi-cylinder-stirling).
- **Teaching:** an open-frame or transparent engine where students can watch the displacer move.

Check whether a listing is **fully assembled** or a **kit**. Assembled engines are tested and only need fuel. Kits are rewarding, but piston fit and friction decide whether the engine runs, so take your time.

## Getting it running

1. Turn the flywheel by hand while the engine is cold. It should spin freely with a slight, springy compression.
2. Fill the spirit lamp with the alcohol named in the manual and light it under the hot end.
3. Wait 30-60 seconds for the hot end to warm up, then give the flywheel a gentle flick in the direction shown in the manual.
4. If it stops, wait a little longer and try again. An LTD engine needs a few minutes on the cup before it will start.

## Care and troubleshooting

- **Do not oil the piston or displacer unless the manual says so.** Many graphite and glass cylinders are designed to run dry, and oil makes them sticky.
- **Will not start:** usually too little heat, too much friction or an air leak. Check that the flywheel spins freely and the cylinder screws are snug.
- **Starts, then slows down:** the cold side is warming up. Let it cool, or improve its heat sink.
- Never leave a lit lamp unattended, and keep it away from paper, curtains and small children.

## FAQ

**How long will a Stirling engine run?** As long as the temperature difference lasts - a lamp runs until its alcohol is used up, and an LTD engine runs until the drink underneath cools.

**Is a Stirling engine safe indoors?** Yes, with normal care around an open flame. There is no exhaust and no fuel inside the engine, and LTD models use no flame at all.

**Can a model Stirling engine make electricity?** Small models with a built-in generator can light an LED. They are demonstrations rather than power sources.

Next, read our [model engine buying guide](/blog/model-engine-buying-guide-which-type-to-choose) to compare Stirling engines with steam and gasoline models.
'''),

a('model-engine-buying-guide-which-type-to-choose',
  'Model Engine Buying Guide: Stirling, Steam, Electric Kit or Gas & Nitro?',
  'Model Engine Buying Guide: Which Type to Choose',
  'Stirling, live steam, electric-driven kit or gasoline/nitro? Compare fuel, noise, skill level and where each model engine can run before you buy.',
  'Compare the four main kinds of working model engine - Stirling, live steam, electric-driven assembly kits and gasoline or nitro engines - and find the right one for your space, budget and experience.',
  f'{M}/b1a6428d65434eee929375db3c35cd701e665770adadb02a93ba4ca457b71c6f.jpg',
  [f'{IMG}/model-engine-types.svg', f'{M}/b1a6428d65434eee929375db3c35cd701e665770adadb02a93ba4ca457b71c6f.jpg', f'{M}/8fd41329e17f25eb8e3ca5864b60bd1ec92add47e8e9a0dc4569f7611f69f14c.jpg'],
  'model engine buying guide, working model engine, best model engine for beginners, nitro model engine, steam engine model, stirling engine',
  f'''
**Short answer:** pick a **Stirling engine** for a quiet, easy desk model; a **live steam engine** for classic mechanical charm; an **electric-driven metal kit** if you want to build an engine and watch its internals move without any fuel; and a **gasoline or nitro engine** only if you want a real running engine and have an outdoor space to run it.

![Comparison of the four kinds of working model engine by fuel, noise, skill and where they can run]({IMG}/model-engine-types.svg)

## 1. Stirling engines - quiet and beginner friendly

Stirling engines run on outside heat: a small spirit lamp, or a cup of hot coffee for low-temperature models. They are silent apart from a gentle tick, have no exhaust and cost almost nothing to run. Most are sold ready to run. Read [how a Stirling engine works](/blog/how-stirling-engine-works-choosing-first-kit) or browse [Stirling engines](/categories/stirling-engines).

**Best for:** first engines, gifts, desks and classrooms.

## 2. Live steam engines - classic and hands-on

A small boiler heated by fuel tablets, a spirit burner or gas makes real steam that drives a piston and flywheel. Many models, such as the [RETROL SE-03 mill engine](/products/steam-engine-retrol-se-03-working-stationary-mill-boiler-generator-lamp), also drive a generator and light. You will handle a hot boiler and water, so they suit careful beginners and older children with supervision. See our [live steam safety guide](/blog/live-steam-engine-model-safety-maintenance) and the [Steam Engines collection](/categories/steam-engines).

**Best for:** collectors of traditional machinery and STEM demonstrations.

## 3. Electric-driven assembly kits - all the mechanics, no fuel

Precision metal kits like the [TECHING L4 diesel engine kit](/products/inline-engine-teching-l4-diesel-works-build-your-own-10-full-metal-mini) and 3D printed models like the [ENJOMOR inline four](/products/inline-engine-enjomor-3d-printed-four-cylinder-works-build-your-own) are built by hand and then turned by a small electric motor, so you can watch the crankshaft, pistons and valves move. Check each listing for its power source.

![TECHING full metal L4 four-cylinder engine model kit]({M}/8fd41329e17f25eb8e3ca5864b60bd1ec92add47e8e9a0dc4569f7611f69f14c.jpg)

**Best for:** builders who enjoy assembly, and anyone who wants an engine model indoors without fuel or noise.

## 4. Gasoline and nitro engines - the real thing

These are genuine internal combustion engines that fire, rev and sound like full-size engines. Gasoline engines use petrol mixed with oil at the maker's ratio; nitro (glow) engines use model glow fuel with methanol. They need a starter, an ignition or glow battery, fuel and an outdoor run area. A small single cylinder such as the [TOYAN FS-S100AC 3.5cc kit](/products/gas-engine-toyan-kavten-stroke-rc-build-your-own-3-5cc) or an inline twin like the [TOYAN FS-L200GC](/products/gas-engine-toyan-fs-l200gc-7cc-inline-twin-cylinder-four-stroke-air) is the usual first step. V8 and V12 engines come later - see our [V8 buying guide](/blog/v8-model-engine-buying-guide-toyan-cison-enjomor).

![TOYAN FS-L200GC 7cc inline twin-cylinder four-stroke gasoline engine kit]({M}/b1a6428d65434eee929375db3c35cd701e665770adadb02a93ba4ca457b71c6f.jpg)

**Best for:** experienced hobbyists and RC enthusiasts. Browse [Gas & Nitro Engines](/categories/model-engines/gas-nitro-engines).

## Five questions to ask before you buy

1. **Where will it run?** Indoors rules out gasoline and nitro engines.
2. **Kit or assembled?** Kits take hours and patience; assembled engines are tested and ready.
3. **What else is needed?** Fuel, starter, battery and charger, a stand, and for water-cooled engines a radiator or water tank. Listings with "starter kit" or "one key start" include more of this.
4. **Who is it for?** Respect the age rating in the product specifications - most running engines are 14+ or 16+.
5. **Are spare parts available?** Brands such as TOYAN, CISON and ENJOMOR have parts in our [Engine Parts & Upgrades](/categories/parts-accessories/engine-parts) section.

## FAQ

**Which model engine is easiest for a beginner?** A ready-to-run hot-air Stirling engine. It needs only a spirit lamp and a flick of the flywheel.

**Which model engines really run on fuel?** Gasoline and nitro engines burn fuel inside the cylinder, steam engines burn fuel under a boiler, and Stirling engines use outside heat. Electric-driven kits use a motor and no fuel.

**Can I run a gasoline model engine indoors?** No. Exhaust fumes and fuel vapour make it unsafe; always run it outdoors.
'''),

a('gas-nitro-model-engine-first-start-break-in',
  'Gas and Nitro Model Engine First Start: Setup, Break-In and Troubleshooting',
  'Gas & Nitro Model Engine First Start and Break-In',
  'Step-by-step first start for gasoline and nitro model engines: safety, fuel, priming, starting, break-in, needle tuning and fixes for engines that will not start.',
  'A practical first-start checklist for four-stroke gasoline and nitro model engines such as TOYAN, CISON, SEMTO and ENJOMOR - from safety and fuel to break-in, tuning and after-run care.',
  f'{M}/aca5be21f70038331a0cdb25cfe6dc4f4fed221f18b92c4efb5051cd76a862fd.jpg',
  [f'{IMG}/first-start-flow.svg', f'{M}/aca5be21f70038331a0cdb25cfe6dc4f4fed221f18b92c4efb5051cd76a862fd.jpg'],
  'model engine first start, nitro engine break in, gasoline model engine tuning, glow plug engine, toyan engine start',
  f'''
**Short answer:** run the engine outdoors, use exactly the fuel and oil ratio in the manual, start from the factory needle setting, turn it over with the starter in short bursts, run it rich for the first few tanks while varying the throttle, then lean the needle in small steps. Most "won't start" problems come down to fuel, spark or flooding.

![Six steps for a first start: safety, fuel and spark, prime, start, break in, tune]({IMG}/first-start-flow.svg)

## Before you start: safety

- Run the engine **outdoors**, never in a closed room or garage. Exhaust contains carbon monoxide.
- Wear **eye and ear protection**; a running engine can exceed 90 dB.
- Keep a **fire extinguisher** nearby and store fuel away from the engine.
- Keep fingers, hair and loose clothing clear of the flywheel, fan and belts. Exhaust parts get very hot.
- Mount the engine firmly on its stand or a heavy base.

## What you need

- **Fuel:** gasoline engines use petrol mixed with two-stroke oil at the maker's ratio. Nitro (glow) engines use model glow fuel containing methanol and oil. Never mix them up.
- **Starting:** an electric starter, a starter kit or the engine's built-in starter.
- **Ignition:** a charged battery for the ignition module (gasoline) or for the glow plug igniter (nitro).
- **Fuel tank and lines** routed without kinks, and an air filter fitted.

## First start, step by step

1. **Check the build.** Turn the engine by hand: it should pass through compression smoothly. Check that screws, the exhaust and the fuel line are tight.
2. **Set the needles** to the factory setting in the manual. Do not guess.
3. **Prime** until fuel reaches the carburettor, without filling the cylinder.
4. **Switch on the ignition or glow** and engage the starter in **2-3 second bursts**. Long cranking floods the engine and overheats the starter.
5. **Let it warm up** at a fast idle before you touch the needles.

![TOYAN FS-S100AC 3.5cc four-stroke model engine kit]({M}/aca5be21f70038331a0cdb25cfe6dc4f4fed221f18b92c4efb5051cd76a862fd.jpg)

## Break-in: the first few tanks

A new engine has tight piston and bearing clearances. Run the first several tanks **slightly rich** (a little smoke from the exhaust and a burbling note) and vary the throttle. Avoid long full-throttle runs, and let the engine cool between runs. Follow any specific break-in time in your manual.

## Tuning the needle

- Lean the high-speed needle **1/8 turn at a time**, then listen. The engine should rise in rpm and run smoothly.
- If rpm drops, the note goes thin and sharp, or the engine stops when hot, it is **too lean** - richen it straight away. A lean engine runs hot and wears quickly.
- Set the idle or low-speed needle last, so the engine idles reliably and picks up cleanly.

## Troubleshooting

- **Cranks but will not fire:** check the ignition battery or glow plug, then check that fuel actually reaches the carburettor.
- **Fires once and stops:** usually flooded. Remove the plug, turn the engine over to clear the fuel, dry the plug and try again.
- **Runs then dies when hot:** too lean, or overheating. Richen the needle and check cooling - water-cooled engines need the pump and radiator working.
- **Hard to turn over:** too much fuel in the cylinder (hydraulic lock). Never force it with the starter.

Replacement starters, glow plugs, ignition modules, air filters and gaskets are in [Engine Parts & Upgrades](/categories/parts-accessories/engine-parts).

## After each run

- Run the tank dry, or drain it.
- Nitro and methanol engines: methanol attracts moisture, so add a few drops of after-run oil and turn the engine over to protect the bearings.
- Wipe off oil and dust, and store the engine covered in a dry place.

## FAQ

**How long does break-in take?** Usually a few tanks of fuel. Your manual gives the exact recommendation for that engine.

**Can I use car gasoline?** Gasoline engines use ordinary petrol mixed with oil at the ratio the maker specifies, often 92 or 95 octane or higher. Nitro engines must use glow fuel.

**Why does my engine flood?** Usually too much priming or cranking for too long. Use short starter bursts and clear the cylinder before trying again.

New to fuel engines? Start with our [model engine buying guide](/blog/model-engine-buying-guide-which-type-to-choose).
'''),

a('live-steam-engine-model-safety-maintenance',
  'Live Steam Engine Models: How They Work, Safe Firing and Care',
  'Live Steam Engine Models: Safe Firing and Care',
  'How a live steam engine model works, which fuel and water to use, how to fire it safely, and the simple maintenance that keeps boiler and cylinder running.',
  'Everything you need to run a model steam engine safely: boiler, safety valve, fuel and water, lubrication, draining and storage - with tips for RETROL and ENJOMOR steam models.',
  f'{M}/7cbbe1beeef0ad1db740b177bc68d068edf47ff75fd550c27bbb763617a78077.jpg',
  [f'{IMG}/steam-engine-flow.svg', f'{M}/7cbbe1beeef0ad1db740b177bc68d068edf47ff75fd550c27bbb763617a78077.jpg', f'{M}/0c9f1ad53c46b81f346fb212e43ecb3c3f2007ad99bfe2770053abfde492d390.jpg'],
  'live steam engine model, steam engine model kit, model steam engine safety, steam engine boiler, retrol steam engine',
  f'''
**Short answer:** a live steam model heats water in a small boiler; the steam pushes a piston, which turns a flywheel. Fill the boiler with distilled water to the stated level, check the safety valve, fire it with the fuel named in the manual, never let the boiler run dry, and drain and dry the engine after every run.

![How a live steam engine model works: burner, boiler, safety valve, cylinder and flywheel]({IMG}/steam-engine-flow.svg)

## The main parts

- **Boiler** - holds the water. The burner underneath turns it into steam.
- **Safety valve** - releases steam if pressure rises too high. It is the most important part of the engine.
- **Pressure gauge and sight glass** (on larger models) - show pressure and water level.
- **Cylinder** - steam pushes the piston back and forth. Simple *oscillating* cylinders rock on a pivot; *slide-valve* cylinders use a valve like full-size engines.
- **Flywheel** - smooths out the piston strokes and drives pulleys, generators or a mill.

## Fuel and water

- Use the heat source the maker specifies: solid fuel tablets, an alcohol burner or a gas burner. Do not substitute a stronger fuel.
- Fill the boiler with **distilled water**. Tap water leaves scale that blocks pipes and valves.
- Fill only to the level in the manual so there is room for steam.

![RETROL SE-03 stationary mill steam engine with boiler, generator and lamp]({M}/7cbbe1beeef0ad1db740b177bc68d068edf47ff75fd550c27bbb763617a78077.jpg)

## Firing up safely

1. Place the engine on a stable, heat-proof surface away from anything flammable.
2. Fill the boiler, check that the safety valve moves freely and close the steam valve.
3. Light the burner. When pressure builds (a few minutes on small boilers), open the steam valve slowly.
4. Turn the flywheel to clear water from the cylinder. Expect some spitting from condensate at first.
5. **Never let the boiler run dry.** Put out the burner before the water runs low.
6. Never block, tighten or tamper with the safety valve.

Children should only run a steam engine with an adult present: the boiler, burner and exhaust get hot.

## Lubrication and care

- Engines with a lubricator need **steam cylinder oil**, not ordinary machine oil.
- Put a drop of light oil on the crankshaft bearings and moving joints before each session.
- After the run, let the engine cool, open the drain valve or pour out the remaining water, and dry it to prevent corrosion.
- Wipe off oil and soot, and store it covered.

## Choosing a steam engine

- **First steam engine:** a compact vertical or horizontal engine with a simple boiler, such as the [ENJOMOR retro vertical engine with spherical boiler](/products/steam-engine-enjomor-retro-vertical-spherical-boiler-retrol-mini).
- **Display and demonstration:** a stationary plant with a generator and lamp, such as the [RETROL SE-02](/products/steam-engine-retrol-se-02-full-metal-stationary-boiler-generator-street) or [SE-03](/products/steam-engine-retrol-se-03-working-stationary-mill-boiler-generator-lamp).
- **Something different:** steam cars, boats and locomotives in the [Steam Engines collection](/categories/steam-engines).

![ENJOMOR retro vertical steam engine with spherical boiler]({M}/0c9f1ad53c46b81f346fb212e43ecb3c3f2007ad99bfe2770053abfde492d390.jpg)

Whistles, burners and fittings are in [Stirling & Steam Parts](/categories/parts-accessories/stirling-steam-parts).

## FAQ

**Is a model steam engine dangerous?** It is safe when used as directed with a working safety valve. The risks are hot surfaces, the open flame and letting the boiler run dry.

**Why does my steam engine spit water?** Condensate collects in the cold cylinder at start-up. It clears once the engine warms up; drain it if your model has a drain cock.

**How long does a run last?** Usually until the water or fuel runs out - often 10 to 30 minutes on small models, depending on boiler size and load.
'''),

a('3d-metal-model-kit-assembly-tips-tools',
  '3D Metal Model Kit Assembly Tips: Tools, Techniques and Common Mistakes',
  '3D Metal Model Kit Assembly Tips and Tools',
  'Build 3D metal and mechanical model kits without frustration: the six tools worth having, step-by-step technique, and the most common mistakes to avoid.',
  'Practical advice for building metal mechanical model kits from TECHING, Punkbuild and others: the tools that help, how to read the manual, handle small parts and keep moving parts running smoothly.',
  f'{M}/63a1f2076b58f637a49c4edd3b6209e5f56183411d23708a817775acc2e39a32.jpg',
  [f'{IMG}/metal-kit-tools.svg', f'{M}/63a1f2076b58f637a49c4edd3b6209e5f56183411d23708a817775acc2e39a32.jpg', f'{M}/42a055bb96825b40fc11e381495a724d906b293e8a74f77873af0d3e9a5b0de7.jpg'],
  '3d metal model kit, metal puzzle assembly tips, mechanical model kit, steampunk metal kit, teching kit',
  f'''
**Short answer:** sort the parts before you start, follow the manual one step at a time, cut parts cleanly and file off burrs, test-fit before you bend or tighten, and keep every moving part free to turn. A few basic tools make the build far more enjoyable.

![Six useful tools for metal model kits: flush cutters, pliers, tweezers, needle files, precision drivers and a parts tray]({IMG}/metal-kit-tools.svg)

## Know which kind of kit you have

- **Etched sheet-metal kits** - parts are cut from thin metal sheets and joined by bending tabs through slots.
- **Machined screw-together kits** - precise metal parts joined with tiny screws, bearings and gears, like the [TECHING Mechanical Hummingbird](/products/3d-metal-model-teching-mechanical-hummingbird-steampunk-assembly-250pcs). Many of them really move.
- **Wooden mechanical kits** - laser-cut wood with gears and linkages, such as the [Punkbuild Mechanical Eagle](/products/3d-metal-model-punkbuild-wooden-mechanical-eagle-dynamic).

## Tools worth having

- **Flush cutters** for clean cuts from the sheet with no stub.
- **Needle-nose pliers** to fold and twist tabs precisely.
- **Fine tweezers** for small screws, nuts and springs.
- **Needle files** to remove burrs so parts slide and turn freely.
- **Precision screwdrivers** with the hex and Phillips sizes the kit uses.
- **A magnetic or divided parts tray** - small screws disappear fast.

Many kits include basic tools, but better ones make a real difference on a build of several hundred parts.

## Technique, step by step

1. **Read the whole manual first** to see how the sub-assemblies fit together.
2. **Sort and label** parts by step. Keep spare screws aside.
3. **Cut close to the part,** then file the remaining nub flat.
4. **Test-fit before you commit.** Bend tabs or tighten screws only when the part sits correctly.
5. **Twist each tab only once.** Bending metal back and forth weakens it and it can snap.
6. **Check moving parts as you go.** Gears and linkages should turn freely after every step - fixing a stiff joint later means taking the model apart.
7. **Tighten screws snugly, not hard.** Over-tightened screws strip threads and bind bearings.

![TECHING mechanical hummingbird metal model kit]({M}/63a1f2076b58f637a49c4edd3b6209e5f56183411d23708a817775acc2e39a32.jpg)

## Common mistakes

- Building several steps ahead without checking movement.
- Mixing up near-identical parts - compare them against the manual's actual-size drawings.
- Using superglue on moving parts. If you need glue, use a tiny amount on static joints only.
- Forcing a gear train. If it binds, loosen screws one at a time to find the tight spot.

## Finishing and care

- Put a tiny drop of light oil or grease on gears and shafts on moving models.
- Dust with a soft brush or a blower.
- Keep the model away from humidity to prevent tarnish on uncoated metal.

## Which kit to start with?

For a first build, choose a kit of a few hundred parts with a clear manual and a moving mechanism. Bigger centrepieces like the [Punkbuild Mechanical Qilin with LED lights](/products/3d-metal-model-punkbuild-mechanical-qilin-led-lights-1600pcs) are better as a second or third project. Browse all [3D Metal Model Kits](/categories/3d-metal-model-kits).

![Punkbuild mechanical Qilin metal model kit with LED lights]({M}/42a055bb96825b40fc11e381495a724d906b293e8a74f77873af0d3e9a5b0de7.jpg)

## FAQ

**How long does a 3D metal model take to build?** From an evening for small kits to several weekends for large models with over a thousand parts. Product pages list the part count to help you judge.

**Do I need glue?** No. Tab-and-slot and screw-together kits are designed to be built without glue.

**Are metal model kits suitable for children?** Check the age rating on the product page. Small parts and sharp edges make most kits best for teenagers and adults.
'''),

a('v8-model-engine-buying-guide-toyan-cison-enjomor',
  'V8 Model Engine Buying Guide: TOYAN, CISON and ENJOMOR Compared',
  'V8 Model Engine Guide: TOYAN vs CISON vs ENJOMOR',
  'Compare running V8 model engines from TOYAN, CISON and ENJOMOR: displacement, valvetrain, cooling, starting and what else you need before your first run.',
  'A practical comparison of gasoline V8 model engines - TOYAN FS-V800, CISON LS-52 and ENJOMOR GS-V8 PRO - covering displacement, cooling, starting systems, accessories and spare parts.',
  f'{M}/bec0349fa8aaa7ba144d6e81827e3f8fb24745b09c93924ef53d2e5115033a06.jpg',
  [f'{IMG}/v8-layout.svg', f'{M}/bec0349fa8aaa7ba144d6e81827e3f8fb24745b09c93924ef53d2e5115033a06.jpg', f'{M}/3408f93d4da32d9b72a6c014baad043d324b0859e371e8d7c6ab62c428d707c7.jpg'],
  'V8 model engine, working V8 engine model, TOYAN V8, CISON LS-52, ENJOMOR V8, gasoline V8 engine kit',
  f'''
**Short answer:** for a first running V8, the **TOYAN FS-V800** (28cc, OHV) is the most approachable. The **CISON LS-52** (52cc small-block, water-cooled) is a bigger, more realistic step up with good parts support. The **ENJOMOR GS-V8 PRO** (78cc, DOHC, electric start) is a flagship for experienced builders. All three are real gasoline engines that must be run outdoors.

![V8 layout with two banks of four cylinders, and a checklist of what to compare]({IMG}/v8-layout.svg)

## What makes a V8 different

A V8 has two banks of four cylinders set in a V - usually 90 degrees apart - driving one crankshaft. On a model engine that means eight small pistons, a lot of moving parts and that unmistakable V8 sound. It also means more to set up than a single-cylinder engine: ignition for eight cylinders, a capable starter and, on many models, water cooling.

If you have never run a fuel engine, start with a single or twin - see the [model engine buying guide](/blog/model-engine-buying-guide-which-type-to-choose).

## TOYAN FS-V800: the approachable V8

- 28cc, four-stroke, OHV gasoline V8.
- Sold as a [V8 engine kit](/products/v8-engine-toyan-fs-v800wgpc-28cc-ohv-gasoline-build-your-own-works) or as a [complete set with starter kit and stand](/products/v8-engine-toyan-fs-v800wgpc-starter-stand-accessories-one-key-start).
- TOYAN engines are widely used, so tips and spare parts are easy to find.

![TOYAN FS-V800 28cc OHV gasoline V8 engine model kit]({M}/3408f93d4da32d9b72a6c014baad043d324b0859e371e8d7c6ab62c428d707c7.jpg)

## CISON LS-52: the realistic small-block

- 52cc (8 x 6.5cc), 1/5-scale small-block styling, four-stroke.
- Wet water cooling; runs on 92-octane gasoline or higher; around 6 ps from 1,600 to 12,500 rpm according to the maker.
- Strong upgrade and parts range, including a [centrifugal clutch](/products/engine-part-cison-centrifugal-clutch-ls-52-v8), [extension exhaust](/products/engine-part-cison-extension-exhaust-pipe-silencer-ls-52-v8) and a [Bluetooth MCU controller](/products/engine-part-cison-mcu-bluetooth-controller-ls-52-v8).
- See the [CISON LS-52 V8](/products/v8-engine-cison-ls-52-small-block-52cc-water-cooled-4-stroke-8-cylinder).

![CISON LS-52 52cc water-cooled small-block V8 model engine]({M}/bec0349fa8aaa7ba144d6e81827e3f8fb24745b09c93924ef53d2e5115033a06.jpg)

## ENJOMOR GS-V8 PRO: the flagship

- 78cc DOHC gasoline V8, supplied assembled.
- Wet water cooling, CDI and distributor-controlled ignition, and a brushless electric starter for one-key starting.
- Runs on 92/95/98 gasoline; uses 2T engine oil.
- See the [ENJOMOR GS-V8 PRO with starter kit and base](/products/v8-engine-enjomor-gs-v8-pro-78cc-dohc-gasoline-starter-base-one-key).

## Quick comparison

- **Easiest to start with:** TOYAN FS-V800.
- **Most realistic look and upgrade path:** CISON LS-52.
- **Most power and the most features out of the box:** ENJOMOR GS-V8 PRO.
- **Smallest budget:** TOYAN. **Largest:** ENJOMOR.

## What else you need

- A **starter** if one is not included, plus the ignition battery and a charger.
- **Cooling** for water-cooled engines: a water tank or radiator and pump.
- **Fuel** mixed exactly as the manual specifies.
- A **sturdy stand** and an outdoor area to run it, plus eye and ear protection.

Our [first start and break-in guide](/blog/gas-nitro-model-engine-first-start-break-in) walks through the first run step by step. Browse every engine in [V8 Engines](/categories/model-engines/v8-engines) and parts in [Engine Parts & Upgrades](/categories/parts-accessories/engine-parts).

## FAQ

**Do model V8 engines really run on gasoline?** Yes. These are working four-stroke internal combustion engines that burn gasoline mixed with oil.

**Is a V8 a good first engine?** Usually not. A single-cylinder or twin is cheaper, simpler to tune and teaches the basics before you move up to eight cylinders.

**Kit or assembled?** Kits are cheaper and rewarding to build, but must be assembled carefully to run well. Assembled engines are ready for setup and fuel.
'''),
]


def hx(value):
    return "CONVERT(UNHEX('" + binascii.hexlify(value.encode('utf8')).decode() + "') USING utf8mb4)"


def main():
    SVG_DIR.mkdir(parents=True, exist_ok=True)
    for name, data in SVGS.items():
        (SVG_DIR / name).write_text(data, encoding='utf8')
    print(f'-- wrote {len(SVGS)} SVGs to {SVG_DIR}', file=sys.stderr)

    print('SET NAMES utf8mb4;')
    print("SET @author := (SELECT id FROM admin_users ORDER BY id LIMIT 1);")
    for i, art in enumerate(ARTICLES):
        cols = {
            'title': hx(art['title']), 'slug': hx(art['slug']), 'summary': hx(art['summary']),
            'content': hx(art['content']), 'content_type': "'blog'",
            'featured_image': hx(art['featured_image']), 'image_urls': hx(json.dumps(art['image_urls'])),
            'is_published': '1', 'is_featured': '1' if i < 2 else '0',
            'meta_title': hx(art['meta_title']), 'meta_description': hx(art['meta_description']),
            'meta_keywords': hx(art['meta_keywords']), 'author_id': '@author', 'sort_order': str(i),
            'published_at': f'NOW(3) - INTERVAL {i} DAY', 'created_at': f'NOW(3) - INTERVAL {i} DAY', 'updated_at': 'NOW(3)',
        }
        upd = ', '.join(f'{k}=VALUES({k})' for k in cols if k not in ('slug', 'published_at', 'created_at', 'author_id'))
        print(f"INSERT INTO articles ({', '.join(cols)}) VALUES ({', '.join(cols.values())}) ON DUPLICATE KEY UPDATE {upd};")
    print("SELECT id, slug, content_type, is_published, CHAR_LENGTH(content) chars FROM articles ORDER BY id;")


if __name__ == '__main__':
    main()
