// models/categoryAdsModel.js
const CategoryAdsModel = (sequelize, DataTypes) => {
    const CategoryAds = sequelize.define("categoryAds", {

        // ── Primary Key ───────────────────────────────────────────
        id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        // ── Content ───────────────────────────────────────────────
        title:       { type: DataTypes.STRING,       allowNull: true },
        description: { type: DataTypes.STRING(1555), allowNull: true },
        buttonname:  { type: DataTypes.STRING,       allowNull: true },
        ctaLink:     { type: DataTypes.STRING,       allowNull: true },
        banner:      { type: DataTypes.STRING,       allowNull: true },

        // ── Status ────────────────────────────────────────────────
        status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },

        // ── Audit ─────────────────────────────────────────────────
        created_by_id: { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id: { type: DataTypes.INTEGER, allowNull: true },

        // ── Virtual ───────────────────────────────────────────────
        path: {
            type: DataTypes.VIRTUAL,
            get() {
                return `${process.env.URL}public/home/`;
            }
        }

    }, {
        timestamps:      true,
        freezeTableName: true,
    });

    return CategoryAds;
};

module.exports = CategoryAdsModel;