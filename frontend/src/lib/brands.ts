export interface BrandProfile {
  name: string;
  slug: string;
  tagline: string;
  specialty: string;
  description: string;
  highlights: string[];
  faqs: Array<{ question: string; answer: string }>;
  featured?: boolean;
}

export interface TechnicalGuideRef {
  slug: string;
  title: string;
  badge: string;
  keywords: string[];
}

export const CURATED_GUIDES: TechnicalGuideRef[] = [
  {
    slug: 'toyan-model-naming-decoder-complete-engine-lineup',
    title: 'TOYAN Engine Model Decoder & Complete Lineup Guide (S100, L200, L400, B400, L600, V800 & RS Rotary)',
    badge: 'Lineup Decoder',
    keywords: ['toyan', 'howin', 's100', 'l200', 'l400', 'b400', 'l600', 'v800', 'v400', 'rs-s100', 'rs-l200'],
  },
  {
    slug: 'v8-model-engine-buying-guide-toyan-cison-enjomor',
    title: 'Working V8 Model Engine Comparison: TOYAN FS-V800WGPC vs. CISON LS-52 vs. ENJOMOR GS-V8 PRO',
    badge: 'V8 Comparison',
    keywords: ['v8', 'v800', 'cison', 'enjomor', 'toyan', 'gs-v8', 'ls-52', 'small-block', 'v12'],
  },
  {
    slug: 'howin-l6-210-vs-toyan-v8-fs-v800wgpc-multi-cylinder-guide',
    title: 'Inline-6 vs. V8 Model Engines: HOWIN L6-210 (FS-L600) vs. TOYAN FS-V800WGPC Compared',
    badge: 'Multi-Cylinder',
    keywords: ['howin', 'l6', 'l6-210', 'l600', 'inline-6', 'v800', 'v8', 'l400', 'b400'],
  },
  {
    slug: 'toyan-kit-assembly-guide-piston-rings-oil-seals-timing',
    title: 'TOYAN Engine Kit Assembly Masterclass: Paired Piston Rings, Oil Seals, Timing Belts & Build Checks',
    badge: 'Kit Assembly',
    keywords: ['toyan', 'howin', 'kit', 'assembly', 'v800', 'l400', 'b400', 'l200', 'l600', 'cison', 'semto', 'teching'],
  },
  {
    slug: 'toyan-wiring-ignition-guide-glow-plug-cdi-starter-kits',
    title: 'TOYAN Wiring & Ignition Complete Guide: Glow Plug vs. CDI Spark Systems & Starter Kits',
    badge: 'Wiring & CDI',
    keywords: ['wiring', 'cdi', 'ignition', 'starter', 'glow plug', 'spark', 'esc', 'distributor', 'toyan', 'cison', 'semto', 'enjomor'],
  },
  {
    slug: 'model-engine-fuel-oil-mix-guide-nitro-vs-gasoline-2t',
    title: 'Model Engine Fuel & Lubrication Master Guide: 20–25% Nitro vs. 92# Gasoline 2T Mix Ratios',
    badge: 'Fuel & Oil',
    keywords: ['nitro', 'methanol', 'gasoline', 'petrol', 'fuel', '2t', 'toyan', 'cison', 'enjomor', 'semto', 'howin', 'retrol'],
  },
  {
    slug: 'four-stroke-model-engine-carburetor-tuning-no-start-troubleshooting',
    title: 'Carburetor Tuning, Idle Stability & No-Start Troubleshooting Matrix for 4-Stroke Model Engines',
    badge: 'Tuning & Repair',
    keywords: ['carburetor', 'tuning', '4-stroke', 'four-stroke', 'idle', 'toyan', 'cison', 'enjomor', 'semto', 'howin', 'retrol', 'nitro', 'gasoline'],
  },
  {
    slug: 'gas-nitro-model-engine-first-start-break-in',
    title: 'Gas & Nitro Model Engine First Start & Break-In Protocol: Tank-by-Tank Checklist',
    badge: 'First Start',
    keywords: ['first start', 'break-in', 'nitro', 'gasoline', 'petrol', '4-stroke', 'toyan', 'cison', 'enjomor', 'semto', 'retrol'],
  },
  {
    slug: 'toyan-wankel-rotary-engine-guide-rs-s100-rs-l200',
    title: 'Wankel Rotary Model Engines Explained: Setup, Cooling & Tuning for TOYAN RS-S100 and RS-L200',
    badge: 'Wankel Rotary',
    keywords: ['rotary', 'wankel', 'rs-s100', 'rs-l200', 'rotor'],
  },
  {
    slug: 'model-engine-cooling-mounting-bases-rc-chassis-guide',
    title: 'Cooling Loops, Starter Bases & 1:8 RC Chassis Integration (From Bench Stand to Sand Cruiser)',
    badge: 'Bases & RC',
    keywords: ['base', 'stand', 'radiator', 'water-cooled', 'cooling', 'chassis', 'rc', 'crawler', 'sand cruiser', 'vrx', 'hsp', 'toyan'],
  },
  {
    slug: 'how-stirling-engine-works-choosing-first-kit',
    title: 'Stirling Engine Workshop Guide: Layouts, Fuel Rules, Dry Lubrication & Troubleshooting',
    badge: 'Stirling Guide',
    keywords: ['stirling', 'hot air', 'vacuum', 'flame eater', 'enjomor', 'retrol', 'microcosm', 'musa'],
  },
  {
    slug: 'live-steam-engine-model-safety-maintenance',
    title: 'Live Steam Engine Workshop Guide: Boiler Water, Displacement Lubricators & Safe Firing',
    badge: 'Live Steam',
    keywords: ['steam', 'boiler', 'kacio', 'retrol', 'enjomor', 'microcosm', 'oscillating', 'marine'],
  },
  {
    slug: 'retrol-r29-r34-v-twin-complete-buyers-tuning-guide',
    title: 'RETROL R29–R34 4.2cc 45° V-Twin Field Manual: Knucklehead, Panhead & Shovelhead Specs, Tuning & Storage',
    badge: 'RETROL V-Twin',
    keywords: ['retrol', 'r29', 'r30', 'r31', 'r32', 'r33', 'r34', 'knucklehead', 'panhead', 'shovelhead', 'v-twin', 'v2', 'hall sensor'],
  },
  {
    slug: 'hit-and-miss-vs-throttling-governor-engines-retrol-z01-morse-guide',
    title: 'Hit-and-Miss vs. Throttling Governor Engines: Inside the RETROL Z01 Morse & Stationary Speed Control',
    badge: 'Z01 Governor',
    keywords: ['z01', 'morse', 'throttling', 'governor', 'retrol', 'okmo', 'hm-01', 'a16', 'stationary', 'hit-and-miss'],
  },
  {
    slug: 'desktop-steam-stirling-power-generation-guide-se02-fdld01-enjomor',
    title: 'Building a Working Desktop Power Plant: RETROL SE-02 Steam, FDLD-01 Street Lamp & ENJOMOR Stirling Kits',
    badge: 'Steam & Stirling',
    keywords: ['se-02', 'se02', 'fdld-01', 'fdld', 'street lamp', 'generator', 'boiler', 'steam', 'stirling', 'helicopter', 'yh003', 'stove fan', 'retrol', 'enjomor'],
  },
  {
    slug: 'model-engine-ignition-fuel-troubleshooting-master-chart',
    title: 'Cross-Brand Model Engine Bench Reference: Ignition Voltages (1.5V–12V), Fuel Ratios & 5-Gate No-Start Flowchart',
    badge: 'Bench Chart',
    keywords: ['cdi', 'ignition', 'voltage', 'wiring', 'spark plug', 'glow plug', 'fuel', '2t', 'nitro', 'troubleshooting', 'toyan', 'cison', 'enjomor', 'retrol', 'okmo', 'semto', 'howin'],
  },
  {
    slug: 'cison-model-engine-complete-guide-v8-l4-v-twin-specs-break-in',
    title: 'CISON Model Engine Complete Guide: LS-52, Small-Block V8, L4-205, Flathead & V-Twin Specs & Break-In',
    badge: 'CISON Guide',
    keywords: ['cison', 'ls-52', 'small-block', 'v8', 'l4-205', 'l4-175', 'l4-26', 'fg-9', 'fg-vt9', 'fg-vt157', 'fg-15vts', 'fg-18vtp', 'fg-25vtp', 'flathead', 'panhead', 'shovelhead'],
  },
  {
    slug: 'enjomor-gasoline-engine-guide-gs-l4-gs-l6-gs-v8-gs-v12-setup',
    title: 'ENJOMOR Multi-Cylinder Gasoline Engine Guide: GS-L4, GS-D6 DOHC, GS-V8 PRO & GS-V12 Setup',
    badge: 'ENJOMOR Guide',
    keywords: ['enjomor', 'gs-l4', 'gs-d6', 'gs-l6', 'gs-v8', 'gs-v12', 'gs-l2', 'dohc', 'sohc', 'v12'],
  },
  {
    slug: 'hit-and-miss-stationary-model-engine-guide-retrol-okmo-enjomor',
    title: 'Hit-and-Miss & Stationary Model Engine Handbook: RETROL HM-01, A16, OKMO M18/K10/B90 & ENJOMOR Setup',
    badge: 'Hit & Miss',
    keywords: ['hit-and-miss', 'hit and miss', 'stationary', 'retrol', 'hm-01', 'hm-02', 'a16', 'r21', 'r27', 'okmo', 'm18', 'k10', 'b90', 'm04', 'm16', 'm91', 'd06', 'governor'],
  },
  {
    slug: 'miniature-v-twin-motorcycle-engine-guide-musa-hoglet-okmo-cison',
    title: 'Miniature V-Twin Motorcycle Engine Guide: MUSA Hoglet, OKMO H08/H09 & CISON Shovelhead/Panhead',
    badge: 'V-Twin Guide',
    keywords: ['v-twin', 'v2', 'hoglet', 'musa', 'okmo', 'h08', 'h09', 'shovelhead', 'panhead', 'motorcycle', 'cison'],
  },
  {
    slug: 'ruifeiya-v10-150-v12-180-quarter-scale-supercar-engine-guide',
    title: 'RUIFEIYA V10-150 & V12-180 Quarter-Scale Supercar Engine Guide: Cooling, Oiling & First-Start Specs',
    badge: 'Supercar V10/V12',
    keywords: ['ruifeiya', 'v10-150', 'v12-180', 'l4-60', 'l2-30', 'w16', 'supercar', 'quarter-scale', 'v10', 'v12'],
  },
  {
    slug: 'semto-st-nf2-st-fl2-howin-l4-172-nitro-engine-tuning-guide',
    title: 'SEMTO ST-NF2 / ST-FL2 & HOWIN L4-172 / L6-210 Nitro 4-Stroke Setup, Timing & Tuning Guide',
    badge: 'SEMTO & HOWIN',
    keywords: ['semto', 'st-nf2', 'st-fl2', 'howin', 'l4-172', 'l6-210', 'v8-440', 'nitro', '4-stroke'],
  },
  {
    slug: 'teching-full-metal-engine-kit-builders-guide-dm118-dm119-dm115-dm116',
    title: "TECHING Full-Metal Engine Kit Builder's Guide: DM118 V8, DM119 Turbofan, DM115 Diesel & DM116 Radial",
    badge: 'TECHING Kits',
    keywords: ['teching', 'dm118', 'dm119', 'dm115', 'dm116', 'dm229', 'dm135', 't700', 'electric', 'full-metal', 'radial', 'turbofan'],
  },
  {
    slug: 'skymech-turbofan-turbojet-pulse-jet-model-engine-guide',
    title: 'SKYMECH Jet Engine Guide: Trent 900 Turbofan Display Kits vs. Live Combustion Pulse & Mini Turbojets',
    badge: 'Jet & Turbofan',
    keywords: ['skymech', 'trent', 'trent 900', 'turbofan', 'turbojet', 'pulse jet', 'jet', 'turbine'],
  },
  {
    slug: 'live-steam-vacuum-flame-eater-engine-handbook-retrol-boilers',
    title: 'Live Steam, Vacuum Flame-Eater & Stirling Handbook: RETROL SE-01/SE-03, VE-02, R01 & 200mL Boiler Kits',
    badge: 'Steam & Stirling',
    keywords: ['steam', 'boiler', 'se-01', 'se-03', 've-02', 'r01', 'b1', 'b2', 'vacuum', 'flame-eater', 'flame eater', 'stirling', 'retrol', 'hero'],
  },
  {
    slug: 'model-engine-buying-guide-which-type-to-choose',
    title: 'Model Engine Buying Guide: Stirling, Live Steam, Electric Metal Kit, Nitro or Gasoline?',
    badge: 'Buying Guide',
    keywords: ['engine', 'kit', 'model', 'teching', 'skymech', 'metal', 'gift'],
  },
];

export const CURATED_BRANDS: BrandProfile[] = [
  {
    name: 'TOYAN',
    slug: 'toyan',
    tagline: 'CNC-machined four-stroke nitro, gasoline & Wankel rotary model engines',
    specialty: '4-Stroke Nitro, Gasoline & Rotary Engines',
    featured: true,
    description:
      'TOYAN is the benchmark brand for working miniature internal combustion engines — from single-cylinder FS-S100 and twin-cylinder FS-L200 trainers to the 28cc water-cooled FS-V800WGPC V8 and Wankel rotary RS-S100/RS-L200 series. Every TOYAN engine on Kavten is backed by official bilingual PDF manuals, starter wiring diagrams, and matched spare parts.',
    highlights: [
      'Complete lineup from 3.5cc single-cylinder to 28cc OHV V8 & Wankel rotary',
      '44 official TOYAN PDF operating manuals & starter wiring diagrams hosted on Kavten',
      'Available in both DIY build-it-yourself KITs and pre-assembled bench-ready engines',
      'Matched CDI ignition kits, glow plug modules, bases, radiators, and spare parts',
    ],
    faqs: [
      {
        question: 'What is the difference between TOYAN nitro (AC/W) and gasoline (G/GC/WGPC) engines?',
        answer:
          'Nitro TOYAN models (such as FS-L200AC, FS-L400, FS-V800W) use glow plug ignition and run on 20–25% nitromethane RC fuel. Gasoline TOYAN models (FS-L200GC, FS-L400BGC, FS-V800WGPC, FS-V800GCS) use spark plugs with CDI ignition and run on 92# gasoline mixed with 2-stroke engine oil (25:1 break-in, 30:1 normal).',
      },
      {
        question: 'Do TOYAN engine kits include official assembly manuals?',
        answer:
          'Yes. Kavten hosts 44 official TOYAN PDF manuals and starter kit wiring diagrams in our Manuals Library, and automatically includes direct PDF links in your order confirmation email whenever a purchased product has matched documentation.',
      },
      {
        question: 'Which TOYAN engine is best for a first-time builder?',
        answer:
          'For a first running internal combustion engine, the FS-S100AC / FS-S100AT (single-cylinder) or FS-L200AC / FS-L200GC (inline twin) offers straightforward timing and easy tuning before stepping up to an inline-4, boxer-4, or 28cc V8.',
      },
    ],
  },
  {
    name: 'CISON',
    slug: 'cison',
    tagline: 'Scale OHV V-Twin, Inline-4, Flathead, and 44cc–52cc V8 gasoline engines',
    specialty: 'Scale OHV Gasoline & V8 Engines',
    featured: true,
    description:
      'CISON specializes in realistic, high-displacement miniature gasoline engines crafted from CNC aluminum and steel, including the iconic FL4-175 flathead, FG-VT9 V-Twin, and Small-Block V8 (44cc–52cc) series prized by collectors and scale builders for authentic exhaust tone and exposed rocker-arm mechanics.',
    highlights: [
      'Iconic Small-Block V8 (44cc / 52cc) and OHV V-Twin & Flathead-4 designs',
      'Authentic 4-stroke gasoline operation with CDI ignition and water-cooled options',
      'Precision CNC billet housings with anodized valve covers and collector finishes',
      'Dedicated display stands, radiator kits, and replacement gaskets & ignition parts',
    ],
    faqs: [
      {
        question: 'Are CISON engines nitro or gasoline powered?',
        answer:
          'Most flagship CISON engines (including the Small-Block V8, FL4-175 Flathead, and FG-VT9 V-Twin) are 4-stroke gasoline engines using spark plugs and CDI ignition. Always check the product specifications for the exact oil-mix ratio and lubrication method.',
      },
      {
        question: 'How does the CISON V8 compare to the TOYAN FS-V800?',
        answer:
          'CISON V8 engines feature larger displacement (44cc–52cc) with classic American small-block styling and deep low-end sound, while the TOYAN FS-V800 is a compact 28cc DOHC/OHV V8 available as a detailed DIY assembly kit with higher-revving characteristics.',
      },
    ],
  },
  {
    name: 'ENJOMOR',
    slug: 'enjomor',
    tagline: 'Flagship GS-V8 78cc gasoline V8, hit-and-miss, Stirling & steam engines',
    specialty: 'V8, Hit-and-Miss & Precision Stirling Engines',
    featured: true,
    description:
      'ENJOMOR builds mechanical showcase engines spanning precision Stirling hot-air models, classic antique hit-and-miss stationary engines, inline-4 and V8 internal combustion engines (including the flagship 78cc GS-V8 PRO), and live steam units with brass boilers.',
    highlights: [
      'Flagship 78cc GS-V8 DOHC water-cooled gasoline V8 engine model',
      'Classic hit-and-miss and vertical stationary engine reproductions',
      'Balanced multi-cylinder Stirling engines and desktop hot-air generators',
      'Brass-and-steel construction engineered for reliable desktop operation',
    ],
    faqs: [
      {
        question: 'Does ENJOMOR make beginner-friendly indoor engines?',
        answer:
          'Yes. ENJOMOR produces a wide range of Stirling engines powered by an alcohol lamp that run cleanly and quietly indoors, alongside larger outdoor gasoline and hit-and-miss engines for experienced enthusiasts.',
      },
      {
        question: 'Are ENJOMOR engines shipped assembled or as kits?',
        answer:
          'ENJOMOR offers both pre-assembled Ready-to-Run (RTR) models and DIY assembly kits. Each Kavten product page clearly labels whether the unit is an assembly kit or factory-assembled.',
      },
    ],
  },
  {
    name: 'RETROL',
    slug: 'retrol',
    tagline: 'Vintage hit-and-miss, beam steam engines, boilers & mechanical Stirling kits',
    specialty: 'Live Steam, Hit-and-Miss & Retro Mechanical Kits',
    featured: true,
    description:
      'RETROL celebrates industrial-age mechanical engineering with nostalgic hit-and-miss farm engines, double-acting beam and mill steam engines with copper boilers, flame-eater vacuum engines, and full steam-plant workshops.',
    highlights: [
      'Complete live steam engine + copper boiler + street-lamp generator bundles',
      'Antique-style HM-01 / R27 hit-and-miss engines with wooden display bases',
      'DIY metal assembly kits that teach real thermodynamic & valvetrain principles',
      'Compatible replacement boilers, safety valves, brass oilers, and flywheels',
    ],
    faqs: [
      {
        question: 'What water and oil should I use in a RETROL live steam engine?',
        answer:
          'Always fill the boiler with distilled or soft water (never hard tap water) to prevent scale buildup, and use steam cylinder oil in the displacement lubricator with light machine oil on external crank and linkage bearings.',
      },
    ],
  },
  {
    name: 'HOWIN',
    slug: 'howin',
    tagline: 'Inline-6 L6-210 & multi-cylinder CNC gasoline/nitro engine kits',
    specialty: 'Inline-6 & High-Cylinder Precision Kits',
    featured: true,
    description:
      'HOWIN crafts high-cylinder precision engine kits led by the acclaimed L6-210 (21cc DOHC Inline-6) and V8 platforms, combining smooth six-cylinder primary balance with detailed CNC billet machining and official assembly documentation.',
    highlights: [
      'Signature 21cc Inline-6 (L6-210) with dual overhead cams and smooth firing order',
      'Official HOWIN L6-210 English PDF operating & assembly manual hosted on Kavten',
      'Precision-matched liners, timing drive, and water-cooling jacket options',
    ],
    faqs: [
      {
        question: 'Where can I download the HOWIN L6-210 manual?',
        answer:
          'You can preview or download the complete official HOWIN L6-210 English manual directly from the Kavten Manuals Library — free for all builders and also included automatically in post-purchase order emails.',
      },
    ],
  },
  {
    name: 'TECHING',
    slug: 'teching',
    tagline: 'Electric-driven anodized metal engine assembly kits (V8, Turbofan, Inline-4)',
    specialty: 'Electric Anodized 3D Metal Engine Kits',
    featured: true,
    description:
      'TECHING manufactures museum-grade, battery-powered metal assembly kits — from 500+ piece V8 and four-cylinder automotive engines to cutaway turbofan jet engines and mechanical transmissions — letting builders assemble real moving pistons, valves, and fan blades safely indoors with zero fuel.',
    highlights: [
      '100% indoor-safe electric motor drive — no fuel, exhaust, or open flame',
      '300 to 1,000+ CNC-machined anodized aluminum and stainless steel parts',
      'Cutaway housings reveal moving pistons, crankshafts, camshafts, and turbine blades',
      'Ideal mechanical gift for engineers, teens 14+, and office desk displays',
    ],
    faqs: [
      {
        question: 'Do TECHING engines burn fuel?',
        answer:
          'No. TECHING kits are precision electric-driven metal mechanical models powered by a rechargeable lithium battery. Every piston, valve, gear, and turbine blade moves accurately, making them completely safe for indoor desk display.',
      },
    ],
  },
  {
    name: 'SEMTO',
    slug: 'semto',
    tagline: 'Compact ST-NF2 7.0cc inline-twin 4-stroke nitro engines & starter kits',
    specialty: 'Accessible Twin-Cylinder Nitro Engines',
    featured: true,
    description:
      'SEMTO is renowned for the ST-NF2 (7.0cc SOHC inline two-cylinder four-stroke nitro engine) — one of the most popular entry-level multi-cylinder running engine kits thanks to its compact footprint, reliable synchronous belt drive, and affordable complete starter combos.',
    highlights: [
      'Bestselling ST-NF2 7.0cc inline-twin 4-stroke air-cooled nitro engine',
      'Available in vibrant anodized finishes (red, silver, blue, gold) and full starter kits',
      'Synchronous timing belt and high-RPM electric starter motor built in',
    ],
    faqs: [
      {
        question: 'What fuel does the SEMTO ST-NF2 require?',
        answer:
          'The SEMTO ST-NF2 runs on standard 20–25% nitromethane RC model fuel (with lubricant) and uses an F-type four-stroke glow plug paired with a 7.4V–11.1V LiPo battery for the starter and ignition module.',
      },
    ],
  },
  {
    name: 'KACIO',
    slug: 'kacio',
    tagline: 'Precision marine live steam engines, horizontal boilers & brass fittings',
    specialty: 'Marine Live Steam & Model Boilers',
    featured: true,
    description:
      'KACIO builds refined brass-and-steel live steam power plants specifically engineered for RC steam launches, tugboats, and stationary bench displays, featuring vertical and horizontal boilers, reversing slide-valve cylinders, and authentic marine fittings.',
    highlights: [
      'Marine-grade reversing twin-cylinder and single-cylinder steam plants',
      'Matched brass boilers with pressure gauges, safety valves, and water sight glasses',
      'Built for both RC model boat installations and collector desktop displays',
    ],
    faqs: [
      {
        question: 'Can KACIO steam engines be installed inside RC model boats?',
        answer:
          'Yes. Many KACIO engines are specifically sized for scale wooden or fiberglass RC steam launches and include reversing valves compatible with standard RC servos.',
      },
    ],
  },
  {
    name: 'YU XIANG',
    slug: 'yu-xiang',
    tagline: 'GPS-stabilized scale RC helicopters (UH-1, Bell 206, Apache, Airwolf)',
    specialty: 'Scale Flybarless GPS RC Helicopters',
    featured: true,
    description:
      'YU XIANG produces detailed scale flybarless RC helicopters equipped with optical-flow positioning, 6-axis gyro stabilization, and brushless motors — combining realistic military and civilian fuselages with beginner-accessible flight stability.',
    highlights: [
      'Detailed scale replicas including UH-1 Huey, Bell 206, F09-S Seahawk & Apache',
      'Optical flow & GPS hover hold options for confident outdoor and indoor flight',
      'Brushless main & tail motors with modular smart battery packs',
    ],
    faqs: [
      {
        question: 'Are YU XIANG RC helicopters suitable for beginners?',
        answer:
          'Yes. Models with 6G stabilization and optical-flow / GPS altitude hold self-level when you release the sticks, making them far easier to learn on than traditional collective-pitch helicopters.',
      },
    ],
  },
  {
    name: 'SKYMECH',
    slug: 'skymech',
    tagline: 'CNC turbofan jet engines & mechanical desktop display kits',
    specialty: 'Turbofan & Aerospace Mechanical Kits',
    featured: true,
    description:
      'SKYMECH designs detailed cutaway aerospace jet engine models and multi-stage turbofan kits featuring spinning compressor blades, variable-speed electric throttle bases, and precision metal-and-resin components.',
    highlights: [
      'Working cutaway turbofan models with rotating N1/N2 fan & compressor stages',
      'Desktop throttle-lever speed control with LED afterburner effects on select kits',
      'Educational engineering centerpiece for aviation enthusiasts',
    ],
    faqs: [
      {
        question: 'Are SKYMECH jet models electric or kerosene turbines?',
        answer:
          'SKYMECH cutaway turbofans are indoor-safe electric display models with controllable RPM, letting you observe real multi-stage blade rotation safely on a desk.',
      },
    ],
  },
  {
    name: 'HSP',
    slug: 'hsp',
    tagline: '1/10 & 1/8 nitro and brushless RC buggies, trucks & spare parts',
    specialty: 'Nitro & Electric RC Vehicles',
    featured: true,
    description:
      'HSP offers rugged 1/10 and 1/8 scale nitro-powered and electric 4WD RC buggies, monster trucks, and on-road drift cars supported by widely available aluminum upgrade parts and replacement drivetrains.',
    highlights: [
      'Proven 4WD shaft-driven chassis for off-road bashing and on-road speed runs',
      'Both 2-stroke nitro pull-start vehicles and ready-to-run electric models',
      'Comprehensive stock of replacement gears, differentials, arms, and clutches',
    ],
    faqs: [
      {
        question: 'Do you carry spare parts for HSP nitro RC cars?',
        answer:
          'Yes. Kavten stocks matched glow plugs, clutches, fuel tanks, pull-starters, and chassis spare parts under Parts & Accessories → RC Parts.',
      },
    ],
  },
  {
    name: 'VRX',
    slug: 'vrx',
    tagline: '1/8 & 1/10 nitro off-road RC cars, crawlers & TOYAN-compatible chassis',
    specialty: '1/8 & 1/10 Scale RC Chassis & Nitro Cars',
    featured: true,
    description:
      'VRX Racing builds durable 1/8 and 1/10 scale off-road nitro buggies, desert trucks, and heavy-duty crawler chassis platforms — including popular frames used for custom TOYAN four-stroke engine conversions.',
    highlights: [
      'Heavy-duty aluminum chassis plates built to handle high-torque nitro & 4-stroke power',
      'Oil-filled big-bore shocks and steel drivetrain components',
      'Ready-to-run vehicles and builder rolling chassis options',
    ],
    faqs: [
      {
        question: 'Can a TOYAN 4-stroke engine be mounted in a VRX RC car?',
        answer:
          'Yes. Several VRX 1/8 and 1/10 chassis platforms are widely used for TOYAN FS-S100 and FS-L200 conversions with dedicated engine mount brackets and flywheel clutches.',
      },
    ],
  },
  {
    name: 'FLYWING',
    slug: 'flywing',
    tagline: 'GPS H1 flight-controller scale 450-class RC helicopters',
    specialty: '450-Class GPS Scale Helicopters',
    featured: true,
    description:
      'FLYWING is known for large 450-class scale RC helicopters powered by the H1 GPS flight controller — delivering automatic return-to-home, figure-8 autonomous flight modes, and rock-solid outdoor stability.',
    highlights: [
      'Large 450-class scale fuselages (UH-1, Bell 206, BO-105, Airwolf, EC135)',
      'Integrated H1 GPS flight controller with One-Key Return and stabilized hover',
      'Quick-release rotor blades and brushless direct-drive propulsion',
    ],
    faqs: [
      {
        question: 'What makes FLYWING helicopters different from micro RC helicopters?',
        answer:
          'FLYWING helicopters are larger 450-class outdoor aircraft with GPS positioning and return-to-home protection, providing much stronger wind resistance and realistic flight presence.',
      },
    ],
  },
  {
    name: 'Microcosm',
    slug: 'microcosm',
    tagline: 'Collector-grade brass miniature steam & Stirling engines',
    specialty: 'Collector Brass Steam & Stirling Models',
    featured: false,
    description:
      'Microcosm crafts jewel-like miniature brass live steam engines, boilers, and precision hot-air Stirling models designed for discerning collectors who appreciate fine lathe work and heirloom metal finishes.',
    highlights: [
      'Machined solid brass and stainless steel heirloom craftsmanship',
      'Compact desktop live steam and Stirling engines that run smoothly on minimal heat',
    ],
    faqs: [
      {
        question: 'Are Microcosm engines functional or static displays?',
        answer:
          'Microcosm models are fully functional precision miniature engines designed to operate cleanly on alcohol heat or steam pressure.',
      },
    ],
  },
  {
    name: 'MUSA',
    slug: 'musa',
    tagline: 'Stirling hot-air models, mechanical sculptures & desktop engines',
    specialty: 'Stirling & Mechanical Desktop Models',
    featured: false,
    description:
      'MUSA builds eye-catching desktop Stirling engines, generator models, and precision kinetic science kits tailored for STEM demonstrations and executive desk displays.',
    highlights: [
      'Smooth low-friction quartz cylinders and balanced metal flywheels',
      'Great hands-on thermodynamic teaching models and gifts',
    ],
    faqs: [],
  },
  {
    name: 'WLtoys',
    slug: 'wltoys',
    tagline: 'High-speed entry-level brushless RC cars & stunt vehicles',
    specialty: 'High-Speed Electric RC Vehicles',
    featured: false,
    description:
      'WLtoys delivers fast, accessible 1/12 and 1/14 scale brushless and brushed RC desert buggies and rally cars known for strong speed-per-dollar value and easy parts availability.',
    highlights: [
      'High-speed 4WD metal-chassis electric buggies ready to run out of the box',
      'Ideal entry point for backyard and track RC racing',
    ],
    faqs: [],
  },
  {
    name: 'Kavten',
    slug: 'kavten',
    tagline: 'Kavten curated mechanical kits, Stirling engines, 3D metal models & spare parts',
    specialty: 'Curated Store Editions, STEM Kits & Spare Parts',
    featured: false,
    description:
      'The Kavten House Collection brings together quality-inspected Stirling engines, 3D metal assembly models, Tesla coils, bench tools, hardware, and cross-compatible engine spare parts sourced directly from our partner workshops and backed by Kavten support.',
    highlights: [
      'Over 800 curated mechanical kits, STEM models, and hard-to-find spare parts',
      'Inspected, protective-packed, and shipped worldwide with tracking',
      'Backed by Kavten technical support, guides, and maker community',
    ],
    faqs: [
      {
        question: 'What products are listed under the Kavten brand?',
        answer:
          'Unbranded, workshop-direct, and Kavten-curated kits — including 3D metal puzzles, Stirling engines, STEM experiments, display stands, and compatible replacement hardware — are listed under the Kavten house label.',
      },
    ],
  },
];

export function brandToSlug(brand: string): string {
  return String(brand || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getCuratedBrandBySlug(slug: string): BrandProfile | undefined {
  const normalized = brandToSlug(slug);
  return CURATED_BRANDS.find((b) => b.slug === normalized);
}

export function buildFallbackBrandProfile(brandName: string): BrandProfile {
  const clean = brandName.trim();
  return {
    name: clean,
    slug: brandToSlug(clean),
    tagline: `Shop ${clean} working model engines, kits, and compatible spare parts at Kavten`,
    specialty: 'Model Engines, Mechanical Kits & Accessories',
    description: `Browse authentic ${clean} model engines, mechanical kits, RC platforms, and compatible spare parts at Kavten. Every order ships worldwide with protective packaging, tracking, and responsive maker support.`,
    highlights: [
      `Direct selection of ${clean} models and compatible parts`,
      'Protective foam packaging and tracked international shipping',
      'Backed by Kavten technical guides and community forum support',
    ],
    faqs: [
      {
        question: `Does Kavten ship ${clean} products worldwide?`,
        answer: `Yes. All ${clean} kits, engines, and spare parts on Kavten ship worldwide with tracked delivery and protective packaging.`,
      },
    ],
  };
}

export function getRelatedGuidesForContext(contextText: string, limit = 3): TechnicalGuideRef[] {
  const hay = contextText.toLowerCase();
  const scored = CURATED_GUIDES.map((guide) => {
    let score = 0;
    for (const kw of guide.keywords) {
      if (hay.includes(kw)) {
        score += kw.length >= 5 ? 3 : 2;
      }
    }
    return { guide, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length >= limit) {
    return scored.slice(0, limit).map((e) => e.guide);
  }
  const picked = scored.map((e) => e.guide);
  const seen = new Set(picked.map((g) => g.slug));
  for (const fallbackSlug of [
    'model-engine-buying-guide-which-type-to-choose',
    'gas-nitro-model-engine-first-start-break-in',
    'four-stroke-model-engine-carburetor-tuning-no-start-troubleshooting',
  ]) {
    if (picked.length >= limit) break;
    const item = CURATED_GUIDES.find((g) => g.slug === fallbackSlug);
    if (item && !seen.has(item.slug)) {
      picked.push(item);
      seen.add(item.slug);
    }
  }
  return picked.slice(0, limit);
}
