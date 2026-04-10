// models/categoryModel.js
const CategoryModel = (sequelize, DataTypes) => {
    const Category = sequelize.define("category", {

        // ── Primary Key ───────────────────────────────────────────
        id:          { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        // ── Info ──────────────────────────────────────────────────
        name:        { type: DataTypes.STRING,  allowNull: false },
        slug:        { type: DataTypes.STRING,  allowNull: true,  unique: true },
        description: { type: DataTypes.TEXT,    allowNull: true },
        thumbnail:   { type: DataTypes.STRING,  allowNull: true },
        banner:      { type: DataTypes.STRING,  allowNull: true },

        // ── Level ─────────────────────────────────────────────────
        // 1 = Top  |  2 = Sub  |  3 = Sub-Sub
        level: {
            type:         DataTypes.TINYINT,
            allowNull:    false,
            defaultValue: 1,
        },

        // ── Parent Reference ──────────────────────────────────────
        // null  → top level
        // level-1 id → sub category
        // level-2 id → sub-sub category
        parent_id: {
            type:         DataTypes.INTEGER,
            allowNull:    true,
            defaultValue: null,
        },

        // ── Display ───────────────────────────────────────────────
        showinheader: { type: DataTypes.TINYINT, allowNull: true, defaultValue: 0 },

        // ── Status ────────────────────────────────────────────────
        status:       { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },

        // ── Audit ─────────────────────────────────────────────────
        created_by_id: { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id: { type: DataTypes.INTEGER, allowNull: true },

        // ── Virtual ───────────────────────────────────────────────
        path: {
            type: DataTypes.VIRTUAL,
            get() {
                return `${process.env.URL}public/home/`;
            },
        },

    }, {
        timestamps:      true,
        freezeTableName: true,
    });

    // ── Self Associations ─────────────────────────────────────────
    Category.associate = () => {
        Category.hasMany(Category, {
            foreignKey: "parent_id",
            as:         "subCategories",
        });

        Category.belongsTo(Category, {
            foreignKey: "parent_id",
            as:         "parentCategory",
        });
    };

    return Category;
};

module.exports = CategoryModel;