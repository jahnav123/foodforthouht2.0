// Swiggy BreakBox — Campus Cluster Dataset (Illustrative Local Fallback for MCP Adapter)
// NOTE: All campus restaurants inside pilotRadiusKm (<= 1.0 km) are eligible for BreakBox batching.
// A 1.6 km restaurant is included intentionally to demonstrate the 1 km cutoff rule.

export const CAMPUS_CONFIG = {
  campusName: "[Your Campus Name]",
  pickupPoint: "Central Gate — Security Guard Desk",
  pickupSubnote: "Prepaid orders only · Color-coded slot rack · Zero rider wait",
  lunchWindow: {
    id: "lunch-fixed",
    label: "11:30 AM – 2:00 PM",
    arrivalTarget: "11:40 AM",
    confirmPopupTime: "10:50 AM",
    prepStartTime: "11:00 AM",
    dispatchTime: "11:25 AM",
    handoffWindow: "11:35 AM – 11:55 AM",
    cutoffNote: "Same fixed lunch window for all students on campus"
  },
  maxRadiusKm: 1.0,
  maxOrdersPerRider: 4,
  fullDeliveryFee: 35,
  // Option B: Charge full ₹35 upfront; auto-refund difference when prep starts at T-40 min
  feeLadder: {
    1: { finalFee: 35, refund: 0, label: "Solo run (1/4)" },
    2: { finalFee: 24, refund: 11, label: "2-order batch (2/4)" },
    3: { finalFee: 18, refund: 17, label: "3-order batch (3/4)" },
    4: { finalFee: 15, refund: 20, label: "Full batch (4/4)" }
  },
  unitEconomics: {
    aov: 150,
    commissionRate: 0.20,
    riderBase: 42,
    riderPerExtraOrder: 10,
    opsPerOrder: 4,
    pgSupportPerOrder: 5,
    baselinePeakRiderCost: 48
  }
};

export const USER_PROFILE = {
  name: "Aarav",
  defaultBudget: 160,
  dietPreference: "all", // "all" | "veg" | "high-protein"
  favoriteCuisines: ["North Indian Bowls", "Wraps & Rolls", "South Indian"],
  tasteTags: ["High protein", "Mild spice", "Travels warm"],
  pastOrders: [
    { itemId: "bowl-paneer-tikka", count: 5, lastOrdered: "4 days ago", rating: 4.8 },
    { itemId: "roll-chicken-tikka", count: 3, lastOrdered: "Last week", rating: 4.6 },
    { itemId: "thali-mini-veg", count: 2, lastOrdered: "10 days ago", rating: 4.5 },
    { itemId: "dosa-podi-ghee-combo", count: 2, lastOrdered: "2 weeks ago", rating: 4.7 }
  ]
};

export const RESTAURANTS = [
  {
    id: "rest-bowl-lab",
    name: "The Bowl Lab",
    cuisine: "North Indian Bowls",
    distanceKm: 0.4,
    rating: 4.5,
    avgPrepMins: 16,
    heatRetention: "High",
    accent: "#E86F17",
    emoji: "🍛",
    clusterZone: "Zone A · North Gate (≤1 km)",
    eligible: true,
    activeBatchOrders: 2,
    tag: "Fast batch prep",
    menu: [
      {
        id: "bowl-paneer-tikka",
        name: "Paneer Tikka Rice Bowl",
        description: "Chargrilled paneer, jeera rice, makhani drizzle & mint slaw in sealed foil bowl",
        price: 149,
        diet: "veg",
        proteinGrams: 22,
        spice: "Mild",
        calories: 540,
        tags: ["High protein", "Travels warm", "Best seller"],
        prepMins: 15,
        travelSafe: true
      },
      {
        id: "bowl-rajma-chawal",
        name: "Homestyle Rajma Chawal Box",
        description: "Slow-simmered rajma, steamed basmati, pickled onions & masala chaas",
        price: 129,
        diet: "veg",
        proteinGrams: 14,
        spice: "Mild",
        calories: 510,
        tags: ["Budget pick", "Travels warm", "Comfort"],
        prepMins: 12,
        travelSafe: true
      },
      {
        id: "bowl-chicken-curry",
        name: "Pepper Chicken & Rice Bowl",
        description: "Roast chicken morsels, pepper gravy, garlic rice & cucumber salad",
        price: 169,
        diet: "non-veg",
        proteinGrams: 31,
        spice: "Medium",
        calories: 580,
        tags: ["High protein", "Travels warm"],
        prepMins: 17,
        travelSafe: true
      }
    ]
  },
  {
    id: "rest-roll-republic",
    name: "Roll Republic",
    cuisine: "Wraps & Rolls",
    distanceKm: 0.6,
    rating: 4.3,
    avgPrepMins: 14,
    heatRetention: "High",
    accent: "#2D8A68",
    emoji: "🌯",
    clusterZone: "Zone A · North Gate (≤1 km)",
    eligible: true,
    activeBatchOrders: 1,
    tag: "Zero-spill pack",
    menu: [
      {
        id: "roll-chicken-tikka",
        name: "Double Chicken Tikka Roll + Drink",
        description: "Whole-wheat paratha wrap, mint chutney & lime iced tea (sealed cup)",
        price: 155,
        diet: "non-veg",
        proteinGrams: 28,
        spice: "Medium",
        calories: 520,
        tags: ["High protein", "Zero spill", "Quick bite"],
        prepMins: 14,
        travelSafe: true
      },
      {
        id: "roll-soya-malai",
        name: "Protein Soya Chaap Wrap",
        description: "Creamy roasted soya chaap, onions, green chutney in crisp roomali",
        price: 135,
        diet: "veg",
        proteinGrams: 24,
        spice: "Mild",
        calories: 470,
        tags: ["High protein", "Budget pick", "Zero spill"],
        prepMins: 12,
        travelSafe: true
      },
      {
        id: "roll-paneer-bhurji",
        name: "Paneer Bhurji Kathi Duo",
        description: "Two mini kathi rolls stuffed with spiced paneer bhurji & peppers",
        price: 145,
        diet: "veg",
        proteinGrams: 20,
        spice: "Medium",
        calories: 495,
        tags: ["Travels warm", "Zero spill"],
        prepMins: 13,
        travelSafe: true
      }
    ]
  },
  {
    id: "rest-tiffin-express",
    name: "Annapurna Tiffin Express",
    cuisine: "South Indian",
    distanceKm: 0.7,
    rating: 4.6,
    avgPrepMins: 13,
    heatRetention: "Medium-High",
    accent: "#B85D19",
    emoji: "🥘",
    clusterZone: "Zone A · North Gate (≤1 km)",
    eligible: true,
    activeBatchOrders: 1,
    tag: "Campus favorite",
    menu: [
      {
        id: "thali-mini-veg",
        name: "Mini Campus Veg Thali",
        description: "2 soft rotis, dal tadka, seasonal sabzi, jeera rice & curd cup",
        price: 139,
        diet: "veg",
        proteinGrams: 15,
        spice: "Mild",
        calories: 560,
        tags: ["Balanced", "Budget pick", "Travels warm"],
        prepMins: 15,
        travelSafe: true
      },
      {
        id: "dosa-podi-ghee-combo",
        name: "Podi Idli & Mini Millet Bowl",
        description: "4 ghee podi idlis, sambar flask, coconut chutney & lemon rice scoop",
        price: 119,
        diet: "veg",
        proteinGrams: 11,
        spice: "Mild",
        calories: 430,
        tags: ["Budget pick", "Travels warm", "Light"],
        prepMins: 10,
        travelSafe: true
      },
      {
        id: "bowl-egg-curry",
        name: "Homestyle Egg Curry & 3 Rotis",
        description: "2 boiled eggs in tomato-onion masala, 3 chapatis & sliced salad",
        price: 149,
        diet: "non-veg",
        proteinGrams: 21,
        spice: "Medium",
        calories: 530,
        tags: ["High protein", "Travels warm"],
        prepMins: 14,
        travelSafe: true
      }
    ]
  },
  {
    id: "rest-grain-house",
    name: "Green Fork Kitchen",
    cuisine: "Healthy Bowls & Salads",
    distanceKm: 0.9,
    rating: 4.4,
    avgPrepMins: 15,
    heatRetention: "High",
    accent: "#3B7A57",
    emoji: "🥗",
    clusterZone: "Zone A · North Gate (≤1 km)",
    eligible: true,
    activeBatchOrders: 0,
    tag: "High protein",
    menu: [
      {
        id: "bowl-chickpea-quinoa",
        name: "Tandoori Chickpea & Millet Bowl",
        description: "Warm spiced chickpeas, roasted veggies, foxtail millet & hung-curd dip",
        price: 159,
        diet: "veg",
        proteinGrams: 19,
        spice: "Mild",
        calories: 460,
        tags: ["High protein", "Light", "Travels warm"],
        prepMins: 15,
        travelSafe: true
      },
      {
        id: "bowl-grilled-chicken-fit",
        name: "Peri-Peri Grilled Chicken Box",
        description: "Herb-grilled chicken breast, brown rice, sweet corn & garlic yogurt",
        price: 195,
        diet: "non-veg",
        proteinGrams: 36,
        spice: "Medium",
        calories: 520,
        tags: ["High protein", "Fitness", "Travels warm"],
        prepMins: 16,
        travelSafe: true
      },
      {
        id: "wrap-paneer-pesto",
        name: "Grilled Paneer Pesto Sub-Wrap",
        description: "Toasted multigrain wrap with paneer, basil pesto & crunchy lettuce",
        price: 175,
        diet: "veg",
        proteinGrams: 21,
        spice: "Mild",
        calories: 480,
        tags: ["High protein", "Zero spill"],
        prepMins: 13,
        travelSafe: true
      }
    ]
  },
  {
    id: "rest-far-biryani",
    name: "Royal Dastarkhwan Biryani",
    cuisine: "Biryani & Kebabs",
    distanceKm: 1.6,
    rating: 4.5,
    avgPrepMins: 28,
    heatRetention: "High",
    accent: "#8C583A",
    emoji: "🍲",
    clusterZone: "Outside 1 km pilot radius",
    eligible: false,
    ineligibleReason: "1.6 km away — exceeds 1 km BreakBox cluster limit",
    activeBatchOrders: 0,
    tag: "Outside 1 km",
    menu: [
      {
        id: "biryani-hyd-veg",
        name: "Hyderabadi Subz Dum Biryani",
        description: "Fragrant basmati rice with raita & mirchi salan",
        price: 179,
        diet: "veg",
        proteinGrams: 11,
        spice: "Spicy",
        calories: 620,
        tags: ["Slow prep"],
        prepMins: 28,
        travelSafe: false
      }
    ]
  }
];

export const CO_RIDERS_SAMPLE_ORDERS = [
  {
    orderCode: "BB-398",
    studentName: "Diya M.",
    restaurantId: "rest-bowl-lab",
    restaurantName: "The Bowl Lab",
    itemName: "Homestyle Rajma Chawal Box",
    distanceKm: 0.4,
    price: 129,
    tagColor: "#FC8019"
  },
  {
    orderCode: "BB-401",
    studentName: "Rohan K.",
    restaurantId: "rest-roll-republic",
    restaurantName: "Roll Republic",
    itemName: "Protein Soya Chaap Wrap",
    distanceKm: 0.6,
    price: 135,
    tagColor: "#2D8A68"
  },
  {
    orderCode: "BB-403",
    studentName: "Sneha P.",
    restaurantId: "rest-tiffin-express",
    restaurantName: "Annapurna Tiffin Express",
    itemName: "Podi Idli & Mini Millet Bowl",
    distanceKm: 0.7,
    price: 119,
    tagColor: "#3B82F6"
  }
];
