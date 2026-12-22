// Swiggy BreakBox — AI Recommendation, Batching & Unit Economics Engine

import { CAMPUS_CONFIG, CO_RIDERS_SAMPLE_ORDERS } from "./data.js";

export function rankMeals({ restaurants, userProfile, budget, diet = "all", mood = "balanced" }) {
  const candidates = [];

  for (const restaurant of restaurants) {
    if (!restaurant.eligible || restaurant.distanceKm > CAMPUS_CONFIG.maxRadiusKm) continue;

    for (const item of restaurant.menu) {
      if (diet === "veg" && item.diet !== "veg") continue;
      if (diet === "high-protein" && item.proteinGrams < 20) continue;

      const withinBudget = item.price <= budget;
      const past = userProfile.pastOrders.find((p) => p.itemId === item.id);
      const cuisineMatch = userProfile.favoriteCuisines.includes(restaurant.cuisine);

      let score = 50;
      const reasons = [];

      // Taste & order history fit
      if (past) {
        score += 18 + Math.min(past.count * 2, 10);
        reasons.push(`Ordered ${past.count}× before`);
      } else if (cuisineMatch) {
        score += 10;
        reasons.push(`Matches ${restaurant.cuisine}`);
      }

      // Budget fit
      if (withinBudget) {
        score += 14 + Math.min((budget - item.price) / 8, 6);
        reasons.push(`Under ₹${budget} budget`);
      } else {
        score -= (item.price - budget) * 0.9;
      }

      // Warmth & proximity (<= 1 km)
      score += (1.0 - restaurant.distanceKm) * 16;
      if (restaurant.distanceKm <= 0.6) {
        reasons.push(`${restaurant.distanceKm} km · arrives hot`);
      }

      // Travel-safe & prep speed
      if (item.travelSafe) score += 6;
      if (item.prepMins <= 14) {
        score += 4;
        reasons.push(`${item.prepMins}m fast prep`);
      }

      // Mood tuning for "Decide for me"
      if (mood === "protein" && item.proteinGrams >= 20) {
        score += 12;
        reasons.push(`${item.proteinGrams}g protein`);
      } else if (mood === "budget" && item.price <= budget - 15) {
        score += 12;
        reasons.push(`Best value`);
      } else if (mood === "light" && item.calories <= 490) {
        score += 10;
        reasons.push(`${item.calories} kcal light`);
      } else if (mood === "balanced" && item.tags.includes("Travels warm")) {
        score += 5;
      }

      // Restaurant rating
      score += (restaurant.rating - 4.0) * 10;

      candidates.push({
        restaurant,
        item,
        score: Math.round(score),
        withinBudget,
        isFavorite: Boolean(past),
        reasons: reasons.slice(0, 3)
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

export function pickAutoOrderMeal(params) {
  const ranked = rankMeals(params);
  const inBudget = ranked.filter((c) => c.withinBudget);
  return inBudget[0] || ranked[0] || null;
}

export function computeFeeSettlement({ batchMode, batchSize }) {
  const full = CAMPUS_CONFIG.fullDeliveryFee;
  if (batchMode !== "batch") {
    return {
      upfrontFee: full,
      finalFee: full,
      refundAmount: 0,
      effectiveBatchSize: 1,
      tierLabel: "Direct Solo (no batching)",
      savingsPct: 0
    };
  }
  const n = Math.min(Math.max(Number(batchSize) || 1, 1), CAMPUS_CONFIG.maxOrdersPerRider);
  const tier = CAMPUS_CONFIG.feeLadder[n];
  return {
    upfrontFee: full,
    finalFee: tier.finalFee,
    refundAmount: tier.refund,
    effectiveBatchSize: n,
    tierLabel: tier.label,
    savingsPct: Math.round((tier.refund / full) * 100)
  };
}

export function computeUnitEconomics(batchSize) {
  const n = Math.min(Math.max(Number(batchSize) || 1, 1), CAMPUS_CONFIG.maxOrdersPerRider);
  const ue = CAMPUS_CONFIG.unitEconomics;
  const tier = CAMPUS_CONFIG.feeLadder[n];
  const commission = ue.aov * ue.commissionRate;
  const riderTotal = ue.riderBase + (n - 1) * ue.riderPerExtraOrder;
  const riderPerOrder = riderTotal / n;
  const revenuePerOrder = commission + tier.finalFee;
  const costBeforePg = riderPerOrder + ue.opsPerOrder;
  const cm1 = revenuePerOrder - costBeforePg;
  const netCm = cm1 - ue.pgSupportPerOrder;
  return {
    n,
    aov: ue.aov,
    commission,
    studentFee: tier.finalFee,
    refund: tier.refund,
    riderTotal,
    riderPerOrder: Math.round(riderPerOrder * 10) / 10,
    opsPerOrder: ue.opsPerOrder,
    pgSupportPerOrder: ue.pgSupportPerOrder,
    cm1: Math.round(cm1 * 10) / 10,
    netCm: Math.round(netCm * 10) / 10
  };
}

export function buildRiderManifest({ studentOrder, batchMode, batchSize }) {
  const effectiveN = batchMode === "batch" ? Math.min(Math.max(batchSize, 1), 4) : 1;
  const primaryEntry = {
    orderCode: studentOrder.orderCode,
    studentName: `${studentOrder.studentName} (You)`,
    restaurantId: studentOrder.restaurant.id,
    restaurantName: studentOrder.restaurant.name,
    itemName: studentOrder.item.name,
    distanceKm: studentOrder.restaurant.distanceKm,
    price: studentOrder.item.price,
    tagColor: "#FC8019",
    isUser: true
  };
  const extras = batchMode === "batch" ? CO_RIDERS_SAMPLE_ORDERS.slice(0, effectiveN - 1) : [];
  const orders = [primaryEntry, ...extras].sort((a, b) => a.distanceKm - b.distanceKm);

  const uniqueRestaurants = [];
  const seen = new Set();
  for (const o of orders) {
    if (!seen.has(o.restaurantId)) {
      seen.add(o.restaurantId);
      uniqueRestaurants.push({ name: o.restaurantName, distanceKm: o.distanceKm });
    }
  }

  const ue = computeUnitEconomics(effectiveN);
  return {
    orders,
    uniqueRestaurants,
    totalOrders: orders.length,
    maxOrders: CAMPUS_CONFIG.maxOrdersPerRider,
    riderEarnings: ue.riderTotal,
    riderPerOrder: ue.riderPerOrder,
    dropPoint: CAMPUS_CONFIG.pickupPoint
  };
}
