const EmployeeModel = (sequelize, DataTypes) => {
    const Employee = sequelize.define('employee', {

        // ── Primary Key ──────────────────────────────────────────────
        id:          { type: DataTypes.INTEGER,      primaryKey: true, autoIncrement: true },

        // ── Personal Info ────────────────────────────────────────────
        firstname:   { type: DataTypes.STRING,       allowNull: true },
        lastname:    { type: DataTypes.STRING,       allowNull: true },
        gender:      { type: DataTypes.STRING,       allowNull: true },
        designation: { type: DataTypes.STRING,       allowNull: true },

        // ── Contact ──────────────────────────────────────────────────
        phone:       { type: DataTypes.STRING,       allowNull: true },
        email:       { type: DataTypes.STRING,       allowNull: false, unique: true },

        // ── Auth ─────────────────────────────────────────────────────
        password:    { type: DataTypes.STRING(1255), allowNull: true },

        // ── Role & Permissions ───────────────────────────────────────
        // 1 = Main Admin | 0 = Sub User
        is_admin:    { type: DataTypes.TINYINT,      allowNull: false, defaultValue: 0 },

        // Team / role name e.g. Finance, Sales, Support
        role:        { type: DataTypes.STRING,       allowNull: true,  defaultValue: 'STAFF' },

        // Page/module permissions
        // e.g. { dashboard: true, orders: { view: true, create: true } }
        permissions: { type: DataTypes.JSON,         allowNull: true,  defaultValue: {} },

        // ── Media & Status ───────────────────────────────────────────
        image:       { type: DataTypes.STRING(1255), defaultValue: 'null.jpg', allowNull: true },
        status:      { type: DataTypes.TINYINT,      defaultValue: 1 },

        // ── Virtual ──────────────────────────────────────────────────
        path: {
            type: DataTypes.VIRTUAL,
            get() {
                return `${process.env.URL}public/user/`;
            }
        }

    });

    return Employee;
};

module.exports = EmployeeModel;