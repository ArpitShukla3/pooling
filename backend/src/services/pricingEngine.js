const config = require('../config');
const { haversineDistance } = require('../utils/geo');

/**
 * Pricing Engine — Strategy Pattern
 *
 * Computes price using:
 *   price = base_fare + (distance × per_km_rate) + (luggage_fee × luggage_units)
 *           × surge_multiplier - pooling_discount
 *
 * Strategies: StandardPricing, SurgePricing
 */

class PricingStrategy {
    compute(params) {
        throw new Error('PricingStrategy.compute() must be overridden');
    }
}

class StandardPricingStrategy extends PricingStrategy {
    compute({ distance, luggageUnits, poolSize, seatCount }) {
        const c = config.pricing;
        const baseFare = c.baseFare;
        const distanceFare = distance * c.perKmRate;
        const luggageFee = luggageUnits * c.luggageFeePerUnit;
        const subtotal = baseFare + distanceFare + luggageFee;

        // Pooling discount: more passengers = bigger discount
        const poolDiscount = Math.min(
            (poolSize - 1) * c.poolingDiscountPerPassenger,
            c.maxPoolingDiscount
        );
        const discount = subtotal * poolDiscount;
        const price = Math.max(subtotal - discount, baseFare);

        return {
            baseFare: round(baseFare),
            distanceFare: round(distanceFare),
            luggageFee: round(luggageFee),
            surgeMultiplier: 1.0,
            surgeFee: 0,
            poolingDiscount: round(discount),
            poolSize,
            distance: round(distance),
            total: round(price),
        };
    }
}

class SurgePricingStrategy extends PricingStrategy {
    constructor(surgeMultiplier) {
        super();
        this.surgeMultiplier = Math.min(surgeMultiplier, config.pricing.surgeMultiplierMax);
    }

    compute({ distance, luggageUnits, poolSize, seatCount }) {
        const c = config.pricing;
        const baseFare = c.baseFare;
        const distanceFare = distance * c.perKmRate;
        const luggageFee = luggageUnits * c.luggageFeePerUnit;
        const subtotal = (baseFare + distanceFare + luggageFee) * this.surgeMultiplier;
        const surgeFee = subtotal - (baseFare + distanceFare + luggageFee);

        const poolDiscount = Math.min(
            (poolSize - 1) * c.poolingDiscountPerPassenger,
            c.maxPoolingDiscount
        );
        const discount = subtotal * poolDiscount;
        const price = Math.max(subtotal - discount, baseFare);

        return {
            baseFare: round(baseFare),
            distanceFare: round(distanceFare),
            luggageFee: round(luggageFee),
            surgeMultiplier: round(this.surgeMultiplier),
            surgeFee: round(surgeFee),
            poolingDiscount: round(discount),
            poolSize,
            distance: round(distance),
            total: round(price),
        };
    }
}

/**
 * PricingEngine — Factory that selects strategy based on demand
 */
class PricingEngine {
    /**
     * Calculate the surge multiplier based on demand ratio
     * @param {number} activeRides - number of active ride requests
     * @param {number} availableCabs - number of available cabs
     * @returns {number} surge multiplier (1.0 = no surge)
     */
    static getSurgeMultiplier(activeRides, availableCabs) {
        if (availableCabs === 0) return config.pricing.surgeMultiplierMax;
        const demandRatio = activeRides / availableCabs;
        if (demandRatio <= config.pricing.surgeThreshold) return 1.0;

        // Linear surge: 1.0 to surgeMaxMultiplier as demand grows
        const surge = 1.0 + (demandRatio - config.pricing.surgeThreshold) * 1.5;
        return Math.min(surge, config.pricing.surgeMultiplierMax);
    }

    /**
     * Compute price for a ride
     * @param {Object} params
     * @param {number} params.pickupLat
     * @param {number} params.pickupLng
     * @param {number} params.dropLat
     * @param {number} params.dropLng
     * @param {number} params.luggageUnits
     * @param {number} params.seatCount
     * @param {number} params.poolSize
     * @param {number} params.surgeMultiplier - optional, 1.0 = no surge
     * @returns {Object} price breakdown
     */
    static computePrice({ pickupLat, pickupLng, dropLat, dropLng, luggageUnits, seatCount, poolSize, surgeMultiplier = 1.0 }) {
        const distance = haversineDistance(pickupLat, pickupLng, dropLat, dropLng);

        const strategy = surgeMultiplier > 1.0
            ? new SurgePricingStrategy(surgeMultiplier)
            : new StandardPricingStrategy();

        return strategy.compute({ distance, luggageUnits, poolSize, seatCount });
    }
}

function round(n) {
    return Math.round(n * 100) / 100;
}

module.exports = PricingEngine;
