// models/settingsModel.js
const SettingsModel = (sequelize, DataTypes) => {
    const Settings = sequelize.define("settings", {

        id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        // ── Flash Messages (array of strings) ────────────────────
        // e.g. ["Free shipping on orders above K500", "Sale ends Sunday!"]
        flash_messages: {
            type:         DataTypes.JSON,
            allowNull:    true,
            defaultValue: [],
        },

        // ── General Settings ──────────────────────────────────────
        deal_day:           { type: DataTypes.DATE,  allowNull: true },
        free_shipping_cost: { type: DataTypes.FLOAT, allowNull: true },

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

    return Settings;
};

module.exports = SettingsModel;

