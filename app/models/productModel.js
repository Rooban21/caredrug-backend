const ProductModel = (sequelize, DataTypes) => {
    const Product = sequelize.define('product', {
        id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        name: { type: DataTypes.STRING, allowNull: true },
        code: { type: DataTypes.STRING, allowNull: true },
        route: { type: DataTypes.STRING, allowNull: true },
        mainimage: { type: DataTypes.STRING, allowNull: true },
        quantity: { type: DataTypes.STRING, defaultValue: 1 },
        stripeqty: { type: DataTypes.STRING, allowNull: true },
        stockoutlimit: { type: DataTypes.STRING, defaultValue: 25 },

        origincountry: { type: DataTypes.STRING, allowNull: true },

        amount: { type: DataTypes.STRING, allowNull: true },
        strikeamount: { type: DataTypes.STRING, allowNull: true },
        discount: { type: DataTypes.STRING, allowNull: true },
        description: { type: DataTypes.TEXT, allowNull: true },
        descriptionLabel1: { type: DataTypes.TEXT, allowNull: true },
        descriptionLabel2: { type: DataTypes.TEXT, allowNull: true },
        descriptionLabel3: { type: DataTypes.TEXT, allowNull: true },
        descriptionLabel4: { type: DataTypes.TEXT, allowNull: true },
        description1: { type: DataTypes.TEXT, allowNull: true },
        description2: { type: DataTypes.TEXT, allowNull: true },
        description3: { type: DataTypes.TEXT, allowNull: true },
        description4: { type: DataTypes.TEXT, allowNull: true },

        status: { type: DataTypes.INTEGER, defaultValue: 1 },

        // ─── Product Section Flags (3 only) ───────────────────────────────────
        // newarrival  → "Latest Medical Supplies"
        // bestselling → "Our Best-Selling Medical Products"
        // toppicks    → "Most Purchased Medical Items"
        // flashsale   → removed
        newarrival:  { type: DataTypes.INTEGER, defaultValue: 0 },
        bestselling: { type: DataTypes.INTEGER, defaultValue: 0 },
        toppicks:    { type: DataTypes.INTEGER, defaultValue: 0 },

        expecteddelivery: { type: DataTypes.INTEGER, defaultValue: 0 },
        attributes:       { type: DataTypes.JSON,    allowNull: true },
        is_wishlist:      { type: DataTypes.TINYINT, defaultValue: 0 },

        // ─── Category & Brand FK ──────────────────────────────────────────────

        category_id: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: { model: 'category', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'SET NULL',
        },

        brand_id: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: { model: 'brands', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'SET NULL',
        },

        // ─── Generic / Pharma ─────────────────────────────────────────────────

        generic_name: { type: DataTypes.STRING,  allowNull: true },
        ingredients:  { type: DataTypes.TEXT,    allowNull: true },
        prescription: { type: DataTypes.TINYINT, defaultValue: 0 }, // 0 = OTC, 1 = Rx
        expiry_date:  { type: DataTypes.DATEONLY, allowNull: true },
        returnable:   { type: DataTypes.TINYINT, defaultValue: 0 }, // 0 = No, 1 = Yes

        // ─── Product Type (replaces dosage_form + dosage_unit ENUMs) ──────────
        //
        // dosage_form  ← REMOVED (was a hardcoded ENUM)
        // dosage_unit  ← REMOVED (was a hardcoded ENUM)
        //
        // Both are now driven dynamically by `product_type_id` which references
        // the `product_types` table. That table stores:
        //
        //   id | name        | dosage_unit | has_quantity | status
        //   ---+-------------+-------------+--------------+-------
        //   1  | Tablet      | mg          | 1            | 1
        //   2  | Capsule     | mg          | 1            | 1
        //   3  | Syrup       | ml          | 1            | 1
        //   4  | Injection   | IU          | 1            | 1
        //   5  | Cream       | mg          | 0            | 1
        //   6  | Drops       | ml          | 1            | 1
        //   ...
        //
        // Selecting a type automatically determines:
        //   • The unit label shown next to strength values (mg / ml / IU …)
        //   • Whether the product supports quantity variants
        //
        // Migration needed:
        //   ALTER TABLE product_types ADD COLUMN dosage_unit VARCHAR(10) DEFAULT 'mg';

        product_type_id: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: { model: 'product_types', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'SET NULL',
        },

        // ─── Pricing Type ─────────────────────────────────────────────────────
        //
        //  'strength_qty'  → strengths (20mg / 40mg / 100ml), each with its own
        //                    quantity options + per-quantity price.
        //                    Data stored in `strengths` JSON (see below).
        //
        //  'qty_only'      → no strengths; flat list of pack-size options each
        //                    with its own price.
        //                    Data stored in `quantity_options` JSON (see below).
        //
        //  'flat'          → single fixed price, no strengths, no quantities.
        //                    Price stored in `amount`.

        pricing_type: {
            type: DataTypes.ENUM('strength_qty', 'qty_only', 'flat'),
            allowNull: false,
            defaultValue: 'flat',
        },

        // ─── Strengths JSON ───────────────────────────────────────────────────
        //
        // Used when pricing_type = 'strength_qty'.
        // unit is pulled from product_types.dosage_unit of the selected type.
        //
        // [
        //   {
        //     value: 20, unit: 'mg', is_default: true,
        //     quantities: [
        //       { value: 30,  is_best_value: false, price: 200, price_per_unit: 6.67 },
        //       { value: 60,  is_best_value: false, price: 370, price_per_unit: 6.17 },
        //       { value: 100, is_best_value: true,  price: 590, price_per_unit: 5.90 }
        //     ]
        //   },
        //   {
        //     value: 40, unit: 'mg', is_default: false,
        //     quantities: [
        //       { value: 50,  is_best_value: false, price: 350, price_per_unit: 7.00 },
        //       { value: 150, is_best_value: true,  price: 900, price_per_unit: 6.00 }
        //     ]
        //   }
        // ]

        strengths: {
            type: DataTypes.JSON,
            allowNull: true,
            comment: 'Array of { value, unit, is_default, quantities: [{ value, is_best_value, price, price_per_unit }] }',
        },

        // ─── Quantity Options JSON ────────────────────────────────────────────
        //
        // Used when pricing_type = 'qty_only'.
        // label field removed — only is_best_value badge is shown.
        //
        // [
        //   { value: 10,  is_best_value: false, price: 100, price_per_unit: 10.0 },
        //   { value: 50,  is_best_value: false, price: 400, price_per_unit:  8.0 },
        //   { value: 100, is_best_value: true,  price: 700, price_per_unit:  7.0 }
        // ]

        quantity_options: {
            type: DataTypes.JSON,
            allowNull: true,
            comment: 'Array of { value, is_best_value, price, price_per_unit }',
        },

        allow_custom_quantity: { type: DataTypes.TINYINT, defaultValue: 0 },

        // ─── SEO / Meta ───────────────────────────────────────────────────────

        seo_description:     { type: DataTypes.STRING(500), allowNull: true },
        canonical_url:       { type: DataTypes.STRING(500), allowNull: true },
        og_title:            { type: DataTypes.STRING(255), allowNull: true },
        og_description:      { type: DataTypes.STRING(500), allowNull: true },
        og_image:            { type: DataTypes.STRING(500), allowNull: true },
        twitter_title:       { type: DataTypes.STRING(255), allowNull: true },
        twitter_description: { type: DataTypes.STRING(500), allowNull: true },
        twitter_image:       { type: DataTypes.STRING(500), allowNull: true },

        // ─── Misc ─────────────────────────────────────────────────────────────

        faqs: {
            type: DataTypes.JSON,
            allowNull: true,
            comment: 'Array of { question, answer }',
        },

        return_days: { type: DataTypes.INTEGER, allowNull: true },
        topbrand_id: { type: DataTypes.INTEGER, allowNull: true },

        // ─── Audit ────────────────────────────────────────────────────────────

        created_by_id: { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id: { type: DataTypes.INTEGER, allowNull: true },

        // ─── Virtual ──────────────────────────────────────────────────────────

        path: {
            type: DataTypes.VIRTUAL,
            get() {
                return `${process.env.URL}public/product/`;
            },
        },
    }, {
        timestamps: true,
        freezeTableName: true,
    });

    return Product;
};

module.exports = ProductModel;