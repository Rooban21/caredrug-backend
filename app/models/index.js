"use strict";

const { Sequelize, DataTypes } = require("sequelize");
const DB = require("../../config/db.config");

// ─── Database Connection ──────────────────────────────────────────────────────

const sequelize = new Sequelize(
    DB.config.database,
    DB.config.user,
    DB.config.password,
    {
        host:             DB.config.host,
        dialect:          DB.config.dialect,
        logging:          false,
        quoteIdentifiers: false,
        pool: {
            min:     DB.config.pool.min,
            max:     DB.config.pool.max,
            acquire: DB.config.pool.acquire,
            idle:    DB.config.pool.idle,
        },
    }
);

// ─── DB Object ────────────────────────────────────────────────────────────────

const db        = {};
db.Sequelize    = Sequelize;
db.sequelize    = sequelize;

// ─── Models ───────────────────────────────────────────────────────────────────

db.users    = require("./userModel")(sequelize, DataTypes);
db.employee = require("./employeeModel")(sequelize, DataTypes);
db.banners  = require("./bannersModel")(sequelize, DataTypes);
db.testimonials  = require("./testimonialModal")(sequelize, DataTypes);
db.blogs  = require("./blogModel")(sequelize, DataTypes);
db.category = require("./categoryModel")(sequelize, DataTypes);
db.brands = require("./brandModel")(sequelize, DataTypes);
db.settings = require("./settingsModal")(sequelize, DataTypes);
db.categoryads = require("./categoryAdsModel")(sequelize, DataTypes);
db.herocarouselads = require("./heroCarouselAdsModel")(sequelize, DataTypes);
db.products        = require("./productModel")(sequelize, DataTypes);   
db.productsImg = require('./productImageModal')(sequelize, DataTypes);
db.producttypes        = require("./productTypeModel")(sequelize, DataTypes);   
db.notifications        = require("./notificationModel")(sequelize, DataTypes);   


// ─── Relationships ────────────────────────────────────────────────────────────

// Models that track who created/updated them (EMPLOYEE only)
const auditableModels = ["banners" , "testimonials" , "blogs" , 
    "category", "brands","settings" , "categoryads", "herocarouselads",
     "products",   ];



auditableModels.forEach((modelName) => {
    const model = db[modelName];

    model.belongsTo(db.employee, {
        foreignKey: "created_by_id",
        as:         "createdBy",
        constraints: false,
    });

    model.belongsTo(db.employee, {
        foreignKey: "updated_by_id",
        as:         "updatedBy",
        constraints: false,
    });
});


// ─── Category Self-Association ────────────────────────────────────────────────


if (db.category.associate) {
    db.category.associate(db);
}


// ─── Product → Category ───────────────────────────────────────────────────────
// A product belongs to one category (top / sub / sub-sub).
// A category can have many products.
 
// ─── Product → Category ───────────────────────────────────────────────────────
db.products.belongsTo(db.category, {
    foreignKey: "category_id",
    as:         "category",
    constraints: false,
});

db.category.hasMany(db.products, {
    foreignKey: "category_id",
    as:         "products",
    constraints: false,
});

// ─── Category Self-Association (parent chain) ─────────────────────────────────
db.category.belongsTo(db.category, {
    foreignKey: "parent_id",
    as:         "parent",
    constraints: false,
});

db.category.hasMany(db.category, {
    foreignKey: "parent_id",
    as:         "children",
    constraints: false,
});
// ─── Product → Brand ──────────────────────────────────────────────────────────
// A product belongs to one brand.
// A brand can have many products.
 
db.products.belongsTo(db.brands, {
    foreignKey: "brand_id",
    as:         "brand",
    constraints: false,
});
 
db.brands.hasMany(db.products, {
    foreignKey: "brand_id",
    as:         "products",
    constraints: false,
});


// PRODUCT — IMAGES
db.products.hasMany(db.productsImg, { foreignKey: 'product_id' });
db.productsImg.belongsTo(db.products, { foreignKey: 'product_id' });



// ProductType hasMany Products, Product belongsTo one ProductType
db.producttypes.hasMany(db.products, { foreignKey: 'product_type_id', as: 'products' });
db.products.belongsTo(db.producttypes, { foreignKey: 'product_type_id', as: 'productType' });


// ─── Sync ─────────────────────────────────────────────────────────────────────

sequelize
    .sync({ alter: false })
    .then(() => console.log("✅ All tables synced successfully."))
    .catch((err) => console.error("❌ DB sync error:", err.message));

module.exports = db;