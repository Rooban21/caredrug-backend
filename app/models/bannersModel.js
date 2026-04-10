// models/homeBannersModal.js
const BannerModel = (sequelize, DataTypes) => {
    const Banner = sequelize.define('banners', {

        id:          { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        title:       { type: DataTypes.STRING,       allowNull: true },
        image:       { type: DataTypes.STRING,       allowNull: true },
        type:        { type: DataTypes.STRING,       defaultValue: 'banner' },
        url:         { type: DataTypes.STRING,       allowNull: true },
        direction:   { type: DataTypes.STRING,       allowNull: true },
        description: { type: DataTypes.STRING(1555), allowNull: true },
        status:      { type: DataTypes.TINYINT,      defaultValue: 1 },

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
        freezeTableName: true
    });

    return Banner;
};

module.exports = BannerModel;