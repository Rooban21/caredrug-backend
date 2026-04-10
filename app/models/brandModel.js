// models/brandModal.js
const BrandModal = (sequelize, DataTypes) => {
    const Brand = sequelize.define('brands', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },

        name: {
            type: DataTypes.STRING,
            allowNull: false
        },

        route: {
            type: DataTypes.STRING,
            allowNull: true,
            unique: true
        },

        thumbnail: {
            type: DataTypes.STRING,
            allowNull: true
        },

        banner: {
            type: DataTypes.STRING,
            allowNull: true
        },

        status: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 1
        },

        showinheader : {
            type: DataTypes.INTEGER,
            allowNull: true,
            defaultValue: 0
        },


        // ── Audit ─────────────────────────────────────────────────
        created_by_id: { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id: { type: DataTypes.INTEGER, allowNull: true },

        path: {
            type: DataTypes.VIRTUAL,
            get() {
                return `${process.env.URL}public/home/`;
            }
        }
    }, {
        timestamps: true,
        freezeTableName: true
    });

    return Brand;
};

module.exports = BrandModal;
