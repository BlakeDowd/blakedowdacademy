/** Golf ball fitting — speed / flight / spin prefs → ranked recommendations. */

export type SpeedBand = "low" | "mid" | "high" | "tour";
export type SpinLevel = "low" | "mid" | "high";
export type SpinPref = "less" | "balanced" | "more";
export type Priority = "distance" | "control" | "feel" | "greenside";

export type BallProfile = {
  id: string;
  name: string;
  brand: string;
  /** Typical player speed this ball suits best. */
  speedBands: SpeedBand[];
  driverSpin: SpinLevel;
  ironSpin: SpinLevel;
  compression: "soft" | "mid" | "firm";
  launch: "low" | "mid" | "high";
  feel: "soft" | "mid" | "firm";
  cover: "urethane" | "ionomer";
  priceTier: "value" | "mid" | "premium";
  blurb: string;
};

export type BallSelectorInputs = {
  clubHeadSpeedMph: number | null;
  carryYards: number | null;
  landAngleDeg: number | null;
  driverSpin: SpinPref;
  ironSpin: SpinPref;
  priority: Priority;
};

export type BallRecommendation = {
  ball: BallProfile;
  score: number;
  reasons: string[];
};

/** Popular AU retail / online models — fitting guidance, not lab certification. */
export const BALL_CATALOG: BallProfile[] = [
  // —— Titleist (AU #1 tour / shop brand) ——
  {
    id: "titleist-pro-v1",
    name: "Pro V1",
    brand: "Titleist",
    speedBands: ["mid", "high", "tour"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Australia’s default tour ball — mid flight, soft feel, strong greenside spin.",
  },
  {
    id: "titleist-pro-v1x",
    name: "Pro V1x",
    brand: "Titleist",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "firm",
    launch: "high",
    feel: "firm",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Higher flight and more spin — big with faster Aussie swingers who want check.",
  },
  {
    id: "titleist-avx",
    name: "AVX",
    brand: "Titleist",
    speedBands: ["mid", "high"],
    driverSpin: "low",
    ironSpin: "mid",
    compression: "soft",
    launch: "low",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Lower flight, less driver spin — useful in windy AU links conditions.",
  },
  {
    id: "titleist-tour-speed",
    name: "Tour Speed",
    brand: "Titleist",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "mid",
    compression: "mid",
    launch: "mid",
    feel: "mid",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Urethane under the Pro V1 price — common everyday club ball in AU shops.",
  },
  {
    id: "titleist-tour-soft",
    name: "Tour Soft",
    brand: "Titleist",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "mid",
    compression: "soft",
    launch: "mid",
    feel: "soft",
    cover: "ionomer",
    priceTier: "mid",
    blurb: "Soft Titleist with easy distance — popular mid-handicap AU choice.",
  },
  {
    id: "titleist-trufeel",
    name: "TruFeel",
    brand: "Titleist",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "soft",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Soft, high-launch Titleist for moderate speeds — widely stocked in AU.",
  },
  {
    id: "titleist-velocity",
    name: "Velocity",
    brand: "Titleist",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "mid",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Distance-first Titleist — high launch, low spin for club golfers.",
  },

  // —— Srixon (very strong in Australia) ——
  {
    id: "srixon-z-star",
    name: "Z-Star",
    brand: "Srixon",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Soft Srixon tour ball — big with AU club players who like feel + spin.",
  },
  {
    id: "srixon-z-star-xv",
    name: "Z-Star XV",
    brand: "Srixon",
    speedBands: ["high", "tour"],
    driverSpin: "mid",
    ironSpin: "mid",
    compression: "firm",
    launch: "mid",
    feel: "firm",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Firmero Z-Star — penetrating flight for higher speeds.",
  },
  {
    id: "srixon-z-star-diamond",
    name: "Z-Star Diamond",
    brand: "Srixon",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "mid",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Between Z-Star and XV — more spin with a tour flight.",
  },
  {
    id: "srixon-q-star-tour",
    name: "Q-Star Tour",
    brand: "Srixon",
    speedBands: ["low", "mid", "high"],
    driverSpin: "mid",
    ironSpin: "mid",
    compression: "soft",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Soft urethane without full tour price — huge everyday AU seller.",
  },
  {
    id: "srixon-ad333",
    name: "AD333",
    brand: "Srixon",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "soft",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Australia’s classic value ball — soft, high launch, easy distance.",
  },
  {
    id: "srixon-soft-feel",
    name: "Soft Feel",
    brand: "Srixon",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "soft",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Soft Feel distance ball — common in AU supermarket / pro shop bins.",
  },
  {
    id: "srixon-ultimatum-soft",
    name: "Ult Soft",
    brand: "Srixon",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "soft",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Soft distance Srixon aimed at moderate swing speeds.",
  },

  // —— Callaway ——
  {
    id: "callaway-chrome-tour",
    name: "Chrome Tour",
    brand: "Callaway",
    speedBands: ["high", "tour"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Tour urethane with soft feel — strong iron/wedge spin.",
  },
  {
    id: "callaway-chrome-tour-x",
    name: "Chrome Tour X",
    brand: "Callaway",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "firm",
    launch: "high",
    feel: "firm",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Firmero / higher-spin Chrome Tour for faster players.",
  },
  {
    id: "callaway-chrome-soft",
    name: "Chrome Soft",
    brand: "Callaway",
    speedBands: ["low", "mid", "high"],
    driverSpin: "low",
    ironSpin: "mid",
    compression: "soft",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Very soft urethane — long-time AU favourite for feel + distance.",
  },
  {
    id: "callaway-chrome-soft-x",
    name: "Chrome Soft X",
    brand: "Callaway",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "firm",
    launch: "high",
    feel: "firm",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Firmero Chrome Soft sibling — more spin and flight for quicker swingers.",
  },
  {
    id: "callaway-erc-soft",
    name: "ERC Soft",
    brand: "Callaway",
    speedBands: ["low", "mid", "high"],
    driverSpin: "low",
    ironSpin: "mid",
    compression: "soft",
    launch: "mid",
    feel: "soft",
    cover: "ionomer",
    priceTier: "mid",
    blurb: "Soft Callaway with Graphene core — popular mid-tier AU ball.",
  },
  {
    id: "callaway-supersoft",
    name: "Supersoft",
    brand: "Callaway",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "soft",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Ultra-soft distance ball — staple in AU retail for slower speeds.",
  },
  {
    id: "callaway-warbird",
    name: "Warbird",
    brand: "Callaway",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "mid",
    launch: "high",
    feel: "mid",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Classic distance Callaway — durable and cheap for practice / midweek.",
  },

  // —— TaylorMade ——
  {
    id: "taylor-made-tp5",
    name: "TP5",
    brand: "TaylorMade",
    speedBands: ["mid", "high", "tour"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Soft tour urethane — mid flight with strong short-game spin.",
  },
  {
    id: "taylor-made-tp5x",
    name: "TP5x",
    brand: "TaylorMade",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "firm",
    launch: "high",
    feel: "firm",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Firmero TP5 — more flight and spin for higher speeds.",
  },
  {
    id: "taylor-made-tour-response",
    name: "Tour Response",
    brand: "TaylorMade",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "mid",
    compression: "soft",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Soft urethane under TP5 money — very popular AU club-player ball.",
  },
  {
    id: "taylor-made-soft-response",
    name: "Soft Response",
    brand: "TaylorMade",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "soft",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Soft distance TM ball for moderate speeds.",
  },
  {
    id: "taylor-made-distance-plus",
    name: "Distance+",
    brand: "TaylorMade",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "mid",
    launch: "high",
    feel: "mid",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Straight-up distance TM — low spin off the tee.",
  },

  // —— Bridgestone ——
  {
    id: "bridgestone-tour-b-xs",
    name: "Tour B XS",
    brand: "Bridgestone",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "soft",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Soft Bridgestone tour ball — spin and greenside grip.",
  },
  {
    id: "bridgestone-tour-b-x",
    name: "Tour B X",
    brand: "Bridgestone",
    speedBands: ["high", "tour"],
    driverSpin: "mid",
    ironSpin: "mid",
    compression: "firm",
    launch: "mid",
    feel: "firm",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Firmero Tour B — a touch less spin for faster swingers.",
  },
  {
    id: "bridgestone-tour-b-rx",
    name: "Tour B RX",
    brand: "Bridgestone",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "mid",
    compression: "mid",
    launch: "mid",
    feel: "mid",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Tour B for mid-to-high speeds who want a balanced flight.",
  },
  {
    id: "bridgestone-tour-b-rxs",
    name: "Tour B RXS",
    brand: "Bridgestone",
    speedBands: ["mid", "high"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "soft",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Softer / higher-spin RX — more check around the greens.",
  },
  {
    id: "bridgestone-e12-contact",
    name: "e12 Contact",
    brand: "Bridgestone",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "mid",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Distance Bridgestone with contact dimples — easy launch.",
  },
  {
    id: "bridgestone-e6",
    name: "e6",
    brand: "Bridgestone",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "mid",
    feel: "soft",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Straight-flight Bridgestone — popular AU mid-handicap distance ball.",
  },

  // —— Vice (strong online AU) ——
  {
    id: "vice-pro",
    name: "Pro",
    brand: "Vice",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Direct-to-golfer urethane — Pro V1-style profile, popular AU online buy.",
  },
  {
    id: "vice-pro-plus",
    name: "Pro Plus",
    brand: "Vice",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "firm",
    launch: "high",
    feel: "firm",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Higher-spin Vice for faster players who want more check.",
  },
  {
    id: "vice-pro-soft",
    name: "Pro Soft",
    brand: "Vice",
    speedBands: ["low", "mid", "high"],
    driverSpin: "low",
    ironSpin: "mid",
    compression: "soft",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Softer Vice urethane — less driver spin, soft feel.",
  },
  {
    id: "vice-drive",
    name: "Drive",
    brand: "Vice",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "mid",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Vice distance ball — low spin, high launch for moderate speeds.",
  },

  // —— Snell (AU fitting / online favourite) ——
  {
    id: "snell-mtb-prime",
    name: "MTB Prime",
    brand: "Snell",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Dean Snell urethane — strong AU online cult ball for value + spin.",
  },
  {
    id: "snell-mtb-prime-x",
    name: "MTB Prime X",
    brand: "Snell",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "firm",
    launch: "high",
    feel: "firm",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Firmero Snell — more spin and flight for quicker swingers.",
  },
  {
    id: "snell-get-sum",
    name: "Get Sum",
    brand: "Snell",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "soft",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Soft Snell distance ball — cheap sleeves for practice / social golf.",
  },

  // —— Cut (AU DTC) ——
  {
    id: "cut-grey",
    name: "Grey",
    brand: "Cut",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Cut’s mid-spin urethane — popular AU direct-order tour-style ball.",
  },
  {
    id: "cut-blue",
    name: "Blue",
    brand: "Cut",
    speedBands: ["low", "mid", "high"],
    driverSpin: "low",
    ironSpin: "mid",
    compression: "soft",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Softer Cut with less driver spin — easy feel for mid speeds.",
  },
  {
    id: "cut-red",
    name: "Red",
    brand: "Cut",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "firm",
    launch: "high",
    feel: "firm",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Firmero Cut — more spin for higher swing speeds.",
  },

  // —— Wilson ——
  {
    id: "wilson-staff-model",
    name: "Staff Model",
    brand: "Wilson",
    speedBands: ["high", "tour"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Tour urethane with classic soft feel — growing AU tour following.",
  },
  {
    id: "wilson-staff-model-x",
    name: "Staff Model X",
    brand: "Wilson",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "firm",
    launch: "high",
    feel: "firm",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Firmero Staff Model — higher flight and spin.",
  },
  {
    id: "wilson-triad",
    name: "Triad",
    brand: "Wilson",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "mid",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "mid",
    blurb: "3-piece Wilson urethane — solid mid-tier AU option.",
  },
  {
    id: "wilson-duo-soft",
    name: "Duo Soft",
    brand: "Wilson",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "soft",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Very soft distance Wilson — common AU social / practice ball.",
  },

  // —— Mizuno ——
  {
    id: "mizuno-rb-tour",
    name: "RB Tour",
    brand: "Mizuno",
    speedBands: ["high", "tour"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Mizuno tour urethane — soft feel, strong iron spin.",
  },
  {
    id: "mizuno-rb-tour-x",
    name: "RB Tour X",
    brand: "Mizuno",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "firm",
    launch: "high",
    feel: "firm",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Firmero Mizuno tour ball — more spin and flight.",
  },
  {
    id: "mizuno-rb566",
    name: "RB 566",
    brand: "Mizuno",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "soft",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Soft Mizuno distance ball for moderate speeds.",
  },

  // —— Others stocked / popular in AU ——
  {
    id: "kirkland-signature-v3",
    name: "Signature V3",
    brand: "Kirkland",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "mid",
    cover: "urethane",
    priceTier: "value",
    blurb: "Costco urethane — AU bargain hunters’ tour-style ball.",
  },
  {
    id: "maxfli-tour",
    name: "Tour",
    brand: "Maxfli",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Maxfli tour urethane — solid mid-price spin ball when available AU.",
  },
  {
    id: "maxfli-tour-x",
    name: "Tour X",
    brand: "Maxfli",
    speedBands: ["high", "tour"],
    driverSpin: "high",
    ironSpin: "high",
    compression: "firm",
    launch: "high",
    feel: "firm",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Firmero Maxfli Tour — more spin for higher speeds.",
  },
  {
    id: "maxfli-softfli",
    name: "SoftFli",
    brand: "Maxfli",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "soft",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Soft Maxfli distance ball for moderate speeds.",
  },
  {
    id: "volvik-vivid",
    name: "Vivid",
    brand: "Volvik",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "soft",
    launch: "high",
    feel: "soft",
    cover: "ionomer",
    priceTier: "mid",
    blurb: "Bright matte Volvik — easy to find in rough, popular social AU ball.",
  },
  {
    id: "volvik-s4",
    name: "S4",
    brand: "Volvik",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "mid",
    compression: "mid",
    launch: "mid",
    feel: "mid",
    cover: "urethane",
    priceTier: "mid",
    blurb: "Volvik urethane — mid-spin performance with colour options.",
  },
  {
    id: "pinnacle-rush",
    name: "Rush",
    brand: "Pinnacle",
    speedBands: ["low", "mid"],
    driverSpin: "low",
    ironSpin: "low",
    compression: "mid",
    launch: "high",
    feel: "mid",
    cover: "ionomer",
    priceTier: "value",
    blurb: "Hard-wearing distance Pinnacle — cheap AU practice / midweek ball.",
  },
  {
    id: "honma-a1",
    name: "A1",
    brand: "Honma",
    speedBands: ["mid", "high"],
    driverSpin: "mid",
    ironSpin: "mid",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "Honma urethane — soft Japanese feel, found in some AU premium shops.",
  },
  {
    id: "pxg-xtreme",
    name: "Xtreme",
    brand: "PXG",
    speedBands: ["high", "tour"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "mid",
    launch: "mid",
    feel: "soft",
    cover: "urethane",
    priceTier: "premium",
    blurb: "PXG tour urethane — soft feel with strong short-game spin.",
  },
  {
    id: "oncore-vero-x1",
    name: "Vero X1",
    brand: "OnCore",
    speedBands: ["high", "tour"],
    driverSpin: "mid",
    ironSpin: "high",
    compression: "firm",
    launch: "mid",
    feel: "firm",
    cover: "urethane",
    priceTier: "mid",
    blurb: "OnCore metal-weight urethane — niche AU online tour ball.",
  },
];

export function speedBandFromChs(mph: number): SpeedBand {
  if (mph < 85) return "low";
  if (mph < 95) return "mid";
  if (mph < 105) return "high";
  return "tour";
}

/** Rough driver carry → speed band when CHS isn’t entered. */
export function speedBandFromCarry(yards: number): SpeedBand {
  if (yards < 200) return "low";
  if (yards < 240) return "mid";
  if (yards < 275) return "high";
  return "tour";
}

export function resolveSpeedBand(inputs: BallSelectorInputs): SpeedBand | null {
  if (inputs.clubHeadSpeedMph != null && inputs.clubHeadSpeedMph > 0) {
    return speedBandFromChs(inputs.clubHeadSpeedMph);
  }
  if (inputs.carryYards != null && inputs.carryYards > 0) {
    return speedBandFromCarry(inputs.carryYards);
  }
  return null;
}

function spinPrefMatch(pref: SpinPref, ball: SpinLevel): number {
  if (pref === "balanced") return ball === "mid" ? 2 : ball === "high" || ball === "low" ? 1 : 0;
  if (pref === "more") return ball === "high" ? 3 : ball === "mid" ? 1 : 0;
  return ball === "low" ? 3 : ball === "mid" ? 1 : 0;
}

function landAngleHint(deg: number | null): "flat" | "mid" | "steep" | null {
  if (deg == null || !Number.isFinite(deg) || deg <= 0) return null;
  if (deg < 35) return "flat";
  if (deg <= 42) return "mid";
  return "steep";
}

export function recommendBalls(inputs: BallSelectorInputs, limit = 5): BallRecommendation[] {
  const band = resolveSpeedBand(inputs);
  const land = landAngleHint(inputs.landAngleDeg);
  const ranked: BallRecommendation[] = [];

  for (const ball of BALL_CATALOG) {
    let score = 0;
    const reasons: string[] = [];

    if (band) {
      if (ball.speedBands.includes(band)) {
        score += 5;
        reasons.push(`Suits ${band}-speed swingers`);
      } else if (
        (band === "mid" && (ball.speedBands.includes("low") || ball.speedBands.includes("high"))) ||
        (band === "high" && (ball.speedBands.includes("mid") || ball.speedBands.includes("tour")))
      ) {
        score += 2;
        reasons.push("Close speed match");
      } else {
        score -= 2;
      }
    } else {
      score += 1;
    }

    const dSpin = spinPrefMatch(inputs.driverSpin, ball.driverSpin);
    score += dSpin;
    if (dSpin >= 2) {
      reasons.push(
        inputs.driverSpin === "more"
          ? "More driver spin"
          : inputs.driverSpin === "less"
            ? "Less driver spin"
            : "Balanced driver spin",
      );
    }

    const iSpin = spinPrefMatch(inputs.ironSpin, ball.ironSpin);
    score += iSpin;
    if (iSpin >= 2) {
      reasons.push(
        inputs.ironSpin === "more"
          ? "More iron / wedge spin"
          : inputs.ironSpin === "less"
            ? "Less iron spin"
            : "Balanced iron spin",
      );
    }

    if (land === "flat") {
      if (ball.driverSpin === "low" || ball.launch === "low") {
        score += 2;
        reasons.push("Helps a flatter / lower flight");
      }
      if (ball.driverSpin === "high") score -= 1;
    } else if (land === "steep") {
      if (ball.ironSpin === "high" || ball.cover === "urethane") {
        score += 2;
        reasons.push("Good check with a steeper landing");
      }
    }

    switch (inputs.priority) {
      case "distance":
        if (ball.driverSpin === "low") score += 2;
        if (ball.cover === "ionomer" || ball.launch === "high") score += 1;
        if (ball.driverSpin === "low") reasons.push("Built more for distance");
        break;
      case "control":
        if (ball.cover === "urethane") score += 2;
        if (ball.ironSpin === "high") score += 1;
        if (ball.cover === "urethane") reasons.push("Urethane for shot control");
        break;
      case "feel":
        if (ball.feel === "soft") score += 2;
        if (ball.compression === "soft") score += 1;
        if (ball.feel === "soft") reasons.push("Soft feel");
        break;
      case "greenside":
        if (ball.ironSpin === "high" && ball.cover === "urethane") {
          score += 3;
          reasons.push("Strong greenside spin");
        } else if (ball.cover === "urethane") {
          score += 1;
        }
        break;
    }

    if (reasons.length === 0) reasons.push(ball.blurb);

    ranked.push({ ball, score, reasons: reasons.slice(0, 3) });
  }

  ranked.sort((a, b) => b.score - a.score || a.ball.name.localeCompare(b.ball.name));
  return ranked.slice(0, limit);
}

export const DEFAULT_BALL_INPUTS: BallSelectorInputs = {
  clubHeadSpeedMph: null,
  carryYards: null,
  landAngleDeg: null,
  driverSpin: "balanced",
  ironSpin: "balanced",
  priority: "control",
};
