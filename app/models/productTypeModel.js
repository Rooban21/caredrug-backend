const ProductTypeModel = (sequelize, DataTypes) => {
    const ProductType = sequelize.define('product_types', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },

        // ─── Name ─────────────────────────────────────────────────────────────
        // The physical form of the product.
        // Examples: Tablet, Capsule, Syrup, Injection, Cream, Drops, Powder,
        //           Gel, Patch, Inhaler, Ointment, Lotion, Suspension, etc.
        // No ENUM — admin creates these dynamically via the "Manage Types" panel.
        name: {
            type: DataTypes.STRING,
            allowNull: false,
        },

        // ─── Dosage Unit ──────────────────────────────────────────────────────
        // The unit used to express strength values for this product form.
        // This replaces the old dosage_unit ENUM column on the product table.
        //
        // Examples:
        //   Tablet    → mg
        //   Capsule   → mg
        //   Syrup     → ml
        //   Injection → IU  (or mg / ml depending on the drug)
        //   Cream     → mg  (or %)
        //   Drops     → ml
        //
        // Used by the strength builder on the admin product form:
        //   admin selects "Tablet (mg)" → all strength inputs auto-label with "mg"
        //   admin selects "Syrup (ml)"  → all strength inputs auto-label with "ml"
        //
        // Allowed values (not enforced as ENUM so new units can be added without
        // a DB migration):
        //   'mg'  — milligram
        //   'mcg' — microgram
        //   'ml'  — milliliter
        //   'g'   — gram
        //   'IU'  — International Unit
        //   '%'   — percentage
        //   'other'
        dosage_unit: {
            type: DataTypes.STRING(10),
            allowNull: false,
            defaultValue: 'mg',
        },

        // ─── Has Quantity ─────────────────────────────────────────────────────
        // Controls whether the product type supports quantity variants.
        //
        //  1 → product supports qty options (Tablet, Capsule, Injection, Syrup…)
        //  0 → product does NOT support qty options (Cream, Ointment, Lotion…)
        //
        // When has_quantity = 0, the Stripe Qty field is hidden on the product form.
        has_quantity: {
            type: DataTypes.TINYINT,
            allowNull: false,
            defaultValue: 1,
        },

        // ─── Status ───────────────────────────────────────────────────────────
        status: {
            type: DataTypes.TINYINT,
            allowNull: false,
            defaultValue: 1, // 1 = Active, 0 = InActive
        },

        // ─── Audit ────────────────────────────────────────────────────────────
        created_by_id: { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id: { type: DataTypes.INTEGER, allowNull: true },

    }, {
        timestamps: true,
        freezeTableName: true,
    });

    return ProductType;
};

module.exports = ProductTypeModel;