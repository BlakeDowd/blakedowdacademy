/**
 * Club-head catalogue for shaft fitting — typical CG / flight character by model.
 * Coach-facing summaries of how these heads usually behave, not OEM lab certs.
 */

import type { ShaftCategory } from "@/lib/shaftCatalogue";

/** Matches shaft fitter headDesign (except "unknown"). */
export type ClubHeadDesign =
  | "low-spin"
  | "mid"
  | "high-moi"
  | "draw-biased"
  | "fade-biased"
  | "compact-players";

export type ClubHeadProfile = {
  id: string;
  brand: string;
  model: string;
  categories: ShaftCategory[];
  /** Inferred CG / shape bias used by the shaft fitter. */
  design: ClubHeadDesign;
  /** Short plain-language CG / flight note shown after pick. */
  cgNote: string;
  /** Typical stock loft window if useful. */
  loftHint?: string;
};

function h(
  partial: Omit<ClubHeadProfile, "id"> & { id?: string },
): ClubHeadProfile {
  const id =
    partial.id ??
    `${partial.brand}-${partial.model}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  return { ...partial, id };
}

/** Drivers first — expand fairway / hybrid / iron heads later. */
export const CLUB_HEAD_CATALOGUE: ClubHeadProfile[] = [
  // —— Titleist ——
  h({
    brand: "Titleist",
    model: "GT2",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Larger / more stable GT — higher MOI, mid-high launch bias vs GT3/GT4",
    loftHint: "8–12°",
  }),
  h({
    brand: "Titleist",
    model: "GT3",
    categories: ["driver"],
    design: "mid",
    cgNote: "Players mid CG — workable, balanced launch/spin",
    loftHint: "8–11°",
  }),
  h({
    brand: "Titleist",
    model: "GT4",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "Forward / low-spin GT — flatter flight, less spin",
    loftHint: "8–10°",
  }),
  h({
    brand: "Titleist",
    model: "TSR2",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Forgiving TSR — higher MOI, easier launch than TSR3/4",
    loftHint: "8–12°",
  }),
  h({
    brand: "Titleist",
    model: "TSR3",
    categories: ["driver"],
    design: "mid",
    cgNote: "Players mid — adjustable CG track, neutral flight window",
    loftHint: "8–11°",
  }),
  h({
    brand: "Titleist",
    model: "TSR4",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "Smallest / lowest-spin TSR — forward CG bias",
    loftHint: "8–10°",
  }),
  h({
    brand: "Titleist",
    model: "TSi2",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older forgiving Titleist — mid-high launch bias",
  }),
  h({
    brand: "Titleist",
    model: "TSi3",
    categories: ["driver"],
    design: "mid",
    cgNote: "Older players mid Titleist",
  }),
  h({
    brand: "Titleist",
    model: "TSi4",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "Older low-spin Titleist — forward CG",
  }),

  // —— TaylorMade ——
  h({
    brand: "TaylorMade",
    model: "Qi10 Max",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Max MOI Qi10 — very stable, higher launch bias",
    loftHint: "9–12°",
  }),
  h({
    brand: "TaylorMade",
    model: "Qi10",
    categories: ["driver"],
    design: "mid",
    cgNote: "Standard Qi10 — balanced forgiveness / flight",
    loftHint: "8–12°",
  }),
  h({
    brand: "TaylorMade",
    model: "Qi10 LS",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "Low-spin Qi10 — forward CG, flatter window",
    loftHint: "8–10.5°",
  }),
  h({
    brand: "TaylorMade",
    model: "Stealth 2 HD",
    categories: ["driver"],
    design: "draw-biased",
    cgNote: "HD = draw / higher launch bias to help a slice",
  }),
  h({
    brand: "TaylorMade",
    model: "Stealth 2",
    categories: ["driver"],
    design: "mid",
    cgNote: "Standard Stealth 2 — mid CG, everyday flight",
  }),
  h({
    brand: "TaylorMade",
    model: "Stealth 2 Plus",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "Plus = more forward / lower spin than standard Stealth 2",
  }),
  h({
    brand: "TaylorMade",
    model: "SIM2 Max",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Forgiving SIM2 — higher MOI",
  }),
  h({
    brand: "TaylorMade",
    model: "SIM2 Max D",
    categories: ["driver"],
    design: "draw-biased",
    cgNote: "Max D draw bias — helps fade/slice",
  }),
  h({
    brand: "TaylorMade",
    model: "SIM2",
    categories: ["driver"],
    design: "mid",
    cgNote: "Players-leaning SIM2 mid",
  }),
  h({
    brand: "TaylorMade",
    model: "Qi35 Max / Qi35 / Qi35 LS",
    categories: ["driver"],
    design: "mid",
    cgNote: "Pick Max = forgiving, LS = lower spin — default mid if unsure which badge",
    loftHint: "Check Max vs LS stamp",
  }),

  // —— Callaway ——
  h({
    brand: "Callaway",
    model: "Paradym Ai Smoke Max",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Max = highest MOI Smoke — easier launch",
  }),
  h({
    brand: "Callaway",
    model: "Paradym Ai Smoke Max D",
    categories: ["driver"],
    design: "draw-biased",
    cgNote: "Max D draw bias — slice help",
  }),
  h({
    brand: "Callaway",
    model: "Paradym Ai Smoke",
    categories: ["driver"],
    design: "mid",
    cgNote: "Standard Smoke — balanced mid CG",
  }),
  h({
    brand: "Callaway",
    model: "Paradym Ai Smoke Triple Diamond",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "Triple Diamond — compact / lower spin tour window",
  }),
  h({
    brand: "Callaway",
    model: "Paradym / Paradym X",
    categories: ["driver"],
    design: "mid",
    cgNote: "X leans more forgiving; standard Paradym mid-players",
  }),
  h({
    brand: "Callaway",
    model: "Rogue ST Max / Max D",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Rogue ST Max forgiving; Max D adds draw bias (treat as high-MOI if unsure)",
  }),
  h({
    brand: "Callaway",
    model: "Rogue ST Triple Diamond",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "TD low-spin Rogue — forward CG",
  }),
  h({
    brand: "Callaway",
    model: "Elyte / Elyte X / Elyte Triple Diamond",
    categories: ["driver"],
    design: "mid",
    cgNote: "New Callaway family — X more forgiving, TD lower spin; mid if badge unclear",
  }),

  // —— Ping ——
  h({
    brand: "Ping",
    model: "G430 Max",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Max = Ping’s high-MOI forgiving driver",
    loftHint: "9–12°",
  }),
  h({
    brand: "Ping",
    model: "G430 SFT",
    categories: ["driver"],
    design: "draw-biased",
    cgNote: "SFT = straight-flight / draw bias",
  }),
  h({
    brand: "Ping",
    model: "G430 LST",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "LST = low-spin Ping — flatter window",
  }),
  h({
    brand: "Ping",
    model: "G425 Max",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older Max — very forgiving high MOI",
  }),
  h({
    brand: "Ping",
    model: "G425 SFT",
    categories: ["driver"],
    design: "draw-biased",
    cgNote: "Older SFT draw bias",
  }),
  h({
    brand: "Ping",
    model: "G425 LST",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "Older LST low-spin",
  }),
  h({
    brand: "Ping",
    model: "G440 Max / SFT / LST",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "G440 family — Max forgiving, SFT draw, LST low-spin; default Max character if unsure",
  }),
  h({
    brand: "Ping",
    model: "G400 Max / LST",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older G400 — Max high MOI; LST lower spin if stamped",
  }),

  // —— Cobra ——
  h({
    brand: "Cobra",
    model: "Darkspeed Max / X / LS",
    categories: ["driver"],
    design: "mid",
    cgNote: "Max forgiving, X mid, LS low-spin — check badge; mid if unclear",
  }),
  h({
    brand: "Cobra",
    model: "Aerojet / Aerojet LS / MAX",
    categories: ["driver"],
    design: "mid",
    cgNote: "Aerojet mid; LS lower spin; MAX more forgiving",
  }),
  h({
    brand: "Cobra",
    model: "LTDx / LTDx LS / MAX",
    categories: ["driver"],
    design: "mid",
    cgNote: "LTDx family — LS forward/low-spin, MAX higher MOI",
  }),
  h({
    brand: "Cobra",
    model: "DS-ADAPT / DS-ADAPT LS / MAX",
    categories: ["driver"],
    design: "mid",
    cgNote: "Newest Cobra adapt family — LS vs MAX tells spin/MOI story",
  }),

  // —— Srixon ——
  h({
    brand: "Srixon",
    model: "ZX5 / ZXi 5",
    categories: ["driver"],
    design: "mid",
    cgNote: "More forgiving Srixon driver — mid-high launch bias vs ZX7",
  }),
  h({
    brand: "Srixon",
    model: "ZX7 / ZXi 7",
    categories: ["driver"],
    design: "compact-players",
    cgNote: "More compact players Srixon — slightly lower / more workable",
  }),
  h({
    brand: "Srixon",
    model: "ZX Mk II LS",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "LS = lower spin Srixon window",
  }),

  // —— Mizuno ——
  h({
    brand: "Mizuno",
    model: "ST-Max / ST-Max 230",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Max = Mizuno’s forgiving high-MOI driver",
  }),
  h({
    brand: "Mizuno",
    model: "ST-Z / ST-Z 230",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "ST-Z lower spin / more forward than ST-X",
  }),
  h({
    brand: "Mizuno",
    model: "ST-X / ST-X 230",
    categories: ["driver"],
    design: "draw-biased",
    cgNote: "ST-X draw / higher launch bias vs ST-Z",
  }),

  // —— PXG / others ——
  h({
    brand: "PXG",
    model: "0811 XF / GEN6 XF",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "XF = PXG forgiving high-MOI line",
  }),
  h({
    brand: "PXG",
    model: "0811 X / GEN6",
    categories: ["driver"],
    design: "mid",
    cgNote: "Standard PXG players mid",
  }),
  h({
    brand: "PXG",
    model: "Black Ops / Black Ops Tour-1",
    categories: ["driver"],
    design: "mid",
    cgNote: "Tour-1 leans lower spin / more compact than standard Black Ops",
  }),
  h({
    brand: "Honma",
    model: "TW757 / BERES",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Typically easier-launch JP game-improvement character",
  }),
  h({
    brand: "Wilson",
    model: "Dynapower / Staff Model",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Dynapower forgiving; Staff Model more players — default forgiving if unsure",
  }),
  h({
    brand: "Tour Edge",
    model: "Exotics E725 / C725",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Exotics often high-MOI / easy launch in AU fittings",
  }),
  h({
    brand: "Sub 70",
    model: "859 / 849 Pro",
    categories: ["driver"],
    design: "compact-players",
    cgNote: "Compact DTC players-style heads — firmer tip shafts often preferred",
  }),
  h({
    brand: "LA Golf",
    model: "Bel-Air / DJ driver",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "Boutique low-spin leaning heads",
  }),

  // —— Older Titleist ——
  h({
    brand: "Titleist",
    model: "TS2",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older forgiving Titleist — higher MOI than TS3/TS4",
  }),
  h({
    brand: "Titleist",
    model: "TS3",
    categories: ["driver"],
    design: "mid",
    cgNote: "Older players mid Titleist with SureFit CG",
  }),
  h({
    brand: "Titleist",
    model: "TS4",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "Older low-spin Titleist — forward CG",
  }),
  h({
    brand: "Titleist",
    model: "917 D2",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "917 D2 = more forgiving / higher MOI of the 917 pair",
  }),
  h({
    brand: "Titleist",
    model: "917 D3",
    categories: ["driver"],
    design: "compact-players",
    cgNote: "917 D3 = smaller / more workable players head",
  }),
  h({
    brand: "Titleist",
    model: "915 D2",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "915 D2 forgiving vs D3",
  }),
  h({
    brand: "Titleist",
    model: "915 D3",
    categories: ["driver"],
    design: "compact-players",
    cgNote: "915 D3 compact players",
  }),
  h({
    brand: "Titleist",
    model: "913 D2",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "913 D2 more forgiving",
  }),
  h({
    brand: "Titleist",
    model: "913 D3",
    categories: ["driver"],
    design: "compact-players",
    cgNote: "913 D3 smaller pear shape",
  }),
  h({
    brand: "Titleist",
    model: "910 D2 / D3",
    categories: ["driver"],
    design: "mid",
    cgNote: "910 era — D2 more forgiving, D3 more compact; mid if unsure",
  }),
  h({
    brand: "Titleist",
    model: "909 D2 / D3 / Comp",
    categories: ["driver"],
    design: "mid",
    cgNote: "Late-2000s Titleist — D2 forgiving, D3/Comp more players",
  }),
  h({
    brand: "Titleist",
    model: "905 / 907 / 983K",
    categories: ["driver"],
    design: "compact-players",
    cgNote: "Classic smaller Titleist heads — often play lower / firmer tip preference",
  }),

  // —— Older TaylorMade ——
  h({
    brand: "TaylorMade",
    model: "Stealth HD",
    categories: ["driver"],
    design: "draw-biased",
    cgNote: "Original Stealth HD — draw / higher launch bias",
  }),
  h({
    brand: "TaylorMade",
    model: "Stealth",
    categories: ["driver"],
    design: "mid",
    cgNote: "Original Stealth carbon face — mid CG everyday",
  }),
  h({
    brand: "TaylorMade",
    model: "Stealth Plus",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "Original Stealth Plus — lower spin / more forward than standard",
  }),
  h({
    brand: "TaylorMade",
    model: "SIM Max",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "SIM Max forgiving high MOI",
  }),
  h({
    brand: "TaylorMade",
    model: "SIM Max D",
    categories: ["driver"],
    design: "draw-biased",
    cgNote: "SIM Max D draw bias",
  }),
  h({
    brand: "TaylorMade",
    model: "SIM / SIM Titanium",
    categories: ["driver"],
    design: "mid",
    cgNote: "Original SIM players-leaning mid",
  }),
  h({
    brand: "TaylorMade",
    model: "M6 / M6 D-Type",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "M6 forgiving; D-Type adds draw bias",
  }),
  h({
    brand: "TaylorMade",
    model: "M5 / M5 Tour",
    categories: ["driver"],
    design: "mid",
    cgNote: "M5 mid with twist face; Tour more compact / lower spin",
  }),
  h({
    brand: "TaylorMade",
    model: "M4 / M4 D-Type",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "M4 game-improvement; D-Type draw",
  }),
  h({
    brand: "TaylorMade",
    model: "M3 / M3 440",
    categories: ["driver"],
    design: "mid",
    cgNote: "M3 players mid; 440 more compact",
  }),
  h({
    brand: "TaylorMade",
    model: "M2 / M2 D-Type",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "M2 forgiving (2016/17) — high MOI / easy launch",
  }),
  h({
    brand: "TaylorMade",
    model: "M1 / M1 430",
    categories: ["driver"],
    design: "mid",
    cgNote: "M1 adjustable mid; 430 more compact / lower spin leaning",
  }),
  h({
    brand: "TaylorMade",
    model: "R15 / R15 430",
    categories: ["driver"],
    design: "mid",
    cgNote: "R15 mid with front track; 430 smaller",
  }),
  h({
    brand: "TaylorMade",
    model: "SLDR / SLDR Mini",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "SLDR famously low-spin / forward CG — often needs loft or tip help for height",
  }),
  h({
    brand: "TaylorMade",
    model: "JetSpeed / JetSpeed TP",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "JetSpeed easy-launch GI; TP more players",
  }),
  h({
    brand: "TaylorMade",
    model: "R1 / R1 TP",
    categories: ["driver"],
    design: "mid",
    cgNote: "R1 adjustable mid era",
  }),
  h({
    brand: "TaylorMade",
    model: "RocketBallz / RBZ Stage 2",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "RBZ high-launch forgiving heads still common in hand-me-down bags",
  }),
  h({
    brand: "TaylorMade",
    model: "Burner / Burner SuperFast",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Classic Burner easy-launch GI",
  }),
  h({
    brand: "TaylorMade",
    model: "r7 Quad / r7 460",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Early movable-weight TM — generally high MOI / mid-high launch",
  }),

  // —— Older Callaway ——
  h({
    brand: "Callaway",
    model: "Epic Max / Epic Max LS",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Epic Max forgiving; Max LS lower spin of that pair",
  }),
  h({
    brand: "Callaway",
    model: "Epic Speed",
    categories: ["driver"],
    design: "mid",
    cgNote: "Epic Speed mid / speed-focused",
  }),
  h({
    brand: "Callaway",
    model: "Epic Flash / Flash Sub Zero",
    categories: ["driver"],
    design: "mid",
    cgNote: "Flash mid; Sub Zero lower spin",
  }),
  h({
    brand: "Callaway",
    model: "GBB Epic / Epic Sub Zero",
    categories: ["driver"],
    design: "mid",
    cgNote: "Original Epic mid; Sub Zero forward / low-spin",
  }),
  h({
    brand: "Callaway",
    model: "Mavrik / Mavrik Max / Sub Zero",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Mavrik Max most forgiving; Sub Zero low-spin; standard mid-high MOI",
  }),
  h({
    brand: "Callaway",
    model: "Rogue / Rogue Draw / Rogue Sub Zero",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Original Rogue forgiving; Draw = draw bias; Sub Zero low-spin",
  }),
  h({
    brand: "Callaway",
    model: "XR 16 / XR 16 Alpha",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "XR 16 easy launch; Alpha more players",
  }),
  h({
    brand: "Callaway",
    model: "XR / XR Pro",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "XR forgiving; Pro more compact",
  }),
  h({
    brand: "Callaway",
    model: "Big Bertha B21 / B19 / Alpha 815",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Big Bertha line = easy launch / draw-leaning forgiveness",
  }),
  h({
    brand: "Callaway",
    model: "FT Optiforce / FT-i / FT-5",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older FT Callaway — generally high MOI / mid-high launch",
  }),
  h({
    brand: "Callaway",
    model: "RAZR Fit / RAZR Hawk",
    categories: ["driver"],
    design: "mid",
    cgNote: "RAZR-era mid Callaway",
  }),
  h({
    brand: "Callaway",
    model: "Diablo Octane / Diablo Edge",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Diablo easy-launch GI still in many used bags",
  }),

  // —— Older Ping ——
  h({
    brand: "Ping",
    model: "G410 Plus",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "G410 Plus high MOI with movable weight",
  }),
  h({
    brand: "Ping",
    model: "G410 SFT",
    categories: ["driver"],
    design: "draw-biased",
    cgNote: "G410 SFT draw / straight-flight bias",
  }),
  h({
    brand: "Ping",
    model: "G410 LST",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "G410 LST low-spin",
  }),
  h({
    brand: "Ping",
    model: "G400",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Standard G400 — high MOI / mid-high launch (vs LST)",
  }),
  h({
    brand: "Ping",
    model: "G400 SFT",
    categories: ["driver"],
    design: "draw-biased",
    cgNote: "G400 SFT draw bias",
  }),
  h({
    brand: "Ping",
    model: "G30 / G30 SF Tec / LS Tec",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "G30 forgiving; SF Tec draw; LS Tec lower spin",
  }),
  h({
    brand: "Ping",
    model: "G25 / G25 Draw",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "G25 high MOI; Draw model adds draw bias",
  }),
  h({
    brand: "Ping",
    model: "G20 / G15 / G10",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Classic Ping G-series — high MOI / easy launch",
  }),
  h({
    brand: "Ping",
    model: "i25 / Anser",
    categories: ["driver"],
    design: "compact-players",
    cgNote: "Smaller Ping players heads vs G-series",
  }),
  h({
    brand: "Ping",
    model: "Rapture / Rapture V2",
    categories: ["driver"],
    design: "mid",
    cgNote: "Older Ping mid / mixed-material era",
  }),

  // —— Older Cobra ——
  h({
    brand: "Cobra",
    model: "RADSPEED / RADSPEED XB / XB D",
    categories: ["driver"],
    design: "mid",
    cgNote: "RADSPEED mid; XB more forgiving; XB D draw",
  }),
  h({
    brand: "Cobra",
    model: "Speedzone / Speedzone Xtreme",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Speedzone / Xtreme — easy launch high MOI",
  }),
  h({
    brand: "Cobra",
    model: "F9 Speedback / Speedback Driver",
    categories: ["driver"],
    design: "mid",
    cgNote: "F9 mid with CNC milled face era",
  }),
  h({
    brand: "Cobra",
    model: "F8 / F8+",
    categories: ["driver"],
    design: "mid",
    cgNote: "F8 mid; F8+ more compact / lower spin leaning",
  }),
  h({
    brand: "Cobra",
    model: "F7 / F7+",
    categories: ["driver"],
    design: "mid",
    cgNote: "F7 adjustable mid; F7+ smaller",
  }),
  h({
    brand: "Cobra",
    model: "King LTD / LTD Pro / LTD Black",
    categories: ["driver"],
    design: "low-spin",
    cgNote: "LTD / Black often lower-spin Cobra tour windows",
  }),
  h({
    brand: "Cobra",
    model: "Bio Cell / Fly-Z / AMP Cell",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older colourful Cobra GI — easy launch / high MOI",
  }),
  h({
    brand: "Cobra",
    model: "S2 / S3 / ZL",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Early-2010s Cobra forgiving heads",
  }),

  // —— Older Srixon / XXIO / Cleveland ——
  h({
    brand: "Srixon",
    model: "ZX / ZX5 / ZX7 (Mk I)",
    categories: ["driver"],
    design: "mid",
    cgNote: "First ZX gen — ZX5 more forgiving, ZX7 more compact",
  }),
  h({
    brand: "Srixon",
    model: "Z 785 / Z 585",
    categories: ["driver"],
    design: "mid",
    cgNote: "Z 785 players; Z 585 more forgiving",
  }),
  h({
    brand: "Srixon",
    model: "Z 565 / Z 765 / Z 965",
    categories: ["driver"],
    design: "mid",
    cgNote: "565 forgiving, 765 mid, 965 more compact / lower",
  }),
  h({
    brand: "Srixon",
    model: "Z 545 / Z 745 / Z 945",
    categories: ["driver"],
    design: "mid",
    cgNote: "Older Z family — 545 easiest, 945 most compact",
  }),
  h({
    brand: "XXIO",
    model: "XXIO 12 / 11 / 10 / X",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "XXIO = ultra-light easy-launch / high MOI — usually wants light soft shafts",
  }),
  h({
    brand: "Cleveland",
    model: "Launcher XL / XL Lite / HB",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Launcher XL very high MOI / easy launch",
  }),
  h({
    brand: "Cleveland",
    model: "Launcher HB / Turbocharge",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older Cleveland Launcher easy-launch GI",
  }),

  // —— Older Mizuno / Bridgestone / Wilson / others ——
  h({
    brand: "Mizuno",
    model: "ST200 / ST200X / ST200G",
    categories: ["driver"],
    design: "mid",
    cgNote: "ST200 mid; X draw/higher; G lower spin",
  }),
  h({
    brand: "Mizuno",
    model: "ST190 / ST190G",
    categories: ["driver"],
    design: "mid",
    cgNote: "ST190 mid; G more compact / lower spin",
  }),
  h({
    brand: "Mizuno",
    model: "GT180 / GX",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older Mizuno forgiving / mid-high launch",
  }),
  h({
    brand: "Mizuno",
    model: "JPX 900 / JPX 850 / JPX 825",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "JPX driver era — generally easy launch high MOI",
  }),
  h({
    brand: "Bridgestone",
    model: "B1 / B2 / B3",
    categories: ["driver"],
    design: "mid",
    cgNote: "B2 more forgiving, B1/B3 more players — mid if unsure",
  }),
  h({
    brand: "Bridgestone",
    model: "Tour B X / XD-3 / JGR",
    categories: ["driver"],
    design: "mid",
    cgNote: "Tour B X players; JGR more forgiving easy launch",
  }),
  h({
    brand: "Bridgestone",
    model: "J715 / J815 / PHYZ",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older Bridgestone / PHYZ — easy launch JP GI character",
  }),
  h({
    brand: "Wilson",
    model: "D7 / D9 / Launch Pad",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Wilson GI easy-launch / high MOI",
  }),
  h({
    brand: "Wilson",
    model: "Staff Model / FG Tour",
    categories: ["driver"],
    design: "compact-players",
    cgNote: "Staff / FG Tour more compact players shapes",
  }),
  h({
    brand: "Honma",
    model: "TW747 / TW737 / BERES older",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older Honma / BERES — light easy-launch character",
  }),
  h({
    brand: "PXG",
    model: "0811 X GEN2 / GEN3 / GEN4 / GEN5",
    categories: ["driver"],
    design: "mid",
    cgNote: "Earlier PXG 0811 X gens — mid players; XF variants more forgiving",
  }),
  h({
    brand: "PXG",
    model: "0811 XF GEN2 / GEN3 / GEN4 / GEN5",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "XF gens = PXG forgiving high-MOI line",
  }),
  h({
    brand: "Tour Edge",
    model: "Exotics E722 / E721 / EXS",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older Exotics — typically high MOI / easy launch",
  }),
  h({
    brand: "Adams",
    model: "Speedline / Tight Lies driver",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Adams easy-launch GI — still appears in older sets",
  }),
  h({
    brand: "Nike",
    model: "Vapor Fly / Vapor Pro / Covert",
    categories: ["driver"],
    design: "mid",
    cgNote: "Nike mid era — Covert/Vapor still in used bags; Pro more compact",
  }),
  h({
    brand: "Nike",
    model: "SQ / Sumo / Ignite",
    categories: ["driver"],
    design: "high-moi",
    cgNote: "Older Nike square / Sumo — very high MOI / easy launch",
  }),
];

export const CLUB_HEAD_BRANDS = Array.from(
  new Set(CLUB_HEAD_CATALOGUE.map((h) => h.brand)),
).sort();

export function headsForBrand(
  brand: string,
  category: ShaftCategory = "driver",
): ClubHeadProfile[] {
  return CLUB_HEAD_CATALOGUE.filter(
    (h) => h.brand === brand && h.categories.includes(category),
  ).sort((a, b) => a.model.localeCompare(b.model));
}

export function getClubHead(id: string | null | undefined): ClubHeadProfile | null {
  if (!id) return null;
  return CLUB_HEAD_CATALOGUE.find((h) => h.id === id) ?? null;
}

export function brandsForCategory(category: ShaftCategory): string[] {
  return Array.from(
    new Set(
      CLUB_HEAD_CATALOGUE.filter((h) => h.categories.includes(category)).map((h) => h.brand),
    ),
  ).sort();
}
