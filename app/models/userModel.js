const UserModel = (sequelize, DataTypes) => {
    const User = sequelize.define('users', {

        // ── Primary Key ──────────────────────────────────────────────
        id:         { type: DataTypes.INTEGER,      primaryKey: true, autoIncrement: true },

        // ── Personal Info ────────────────────────────────────────────
        firstname:  { type: DataTypes.STRING,       allowNull: true },
        lastname:   { type: DataTypes.STRING,       allowNull: true },
        email:      { type: DataTypes.STRING,       allowNull: false, unique: true },
        phone:      { type: DataTypes.STRING,       allowNull: true },
        dob:        { type: DataTypes.DATEONLY,     allowNull: true },
        gender:     { type: DataTypes.STRING,       allowNull: true },

        // ── Auth ─────────────────────────────────────────────────────
        password:   { type: DataTypes.STRING(1255), allowNull: true },
        code:       { type: DataTypes.STRING,       allowNull: true },

        // ── Address ──────────────────────────────────────────────────
        address:    { type: DataTypes.STRING(2555), allowNull: true },
        city:       { type: DataTypes.STRING,       allowNull: true },
        state:      { type: DataTypes.STRING,       allowNull: true },
        postalcode: { type: DataTypes.STRING,       allowNull: true },
        country:    { type: DataTypes.STRING,       allowNull: true },

        // ── Media & Status ───────────────────────────────────────────
        image:       { type: DataTypes.STRING(1255), defaultValue: 'null.jpg', allowNull: true },
        status:      { type: DataTypes.INTEGER,      defaultValue: 1 },
        is_verified: { type: DataTypes.BOOLEAN,      defaultValue: 0 },

        // ── Virtual ──────────────────────────────────────────────────
        path: {
            type: DataTypes.VIRTUAL,
            get() {
                return `${process.env.URL}public/user/`;
            }
        }

    });

    return User;
};

module.exports = UserModel;