const NotificationModel = (sequelize, DataTypes) => {
    return sequelize.define("notifications", {
        id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        message: { type: DataTypes.STRING, allowNull: false },
        isRead: { type: DataTypes.BOOLEAN, defaultValue: false },
    });
};

module.exports = NotificationModel;


