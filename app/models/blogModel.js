// models/BlogModel.js
const BlogModel = (sequelize, DataTypes) => {
  const Blog = sequelize.define(
    "blog",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

      tagline: { type: DataTypes.STRING(200), allowNull: true }, // "Tips & Tricks"

      title: { type: DataTypes.STRING(255), allowNull: false },

      route: { type: DataTypes.STRING(255), allowNull: true, unique: true }, // slug

      image: { type: DataTypes.STRING(255), allowNull: true },

      desc_html: { type: DataTypes.TEXT("long"), allowNull: false }, // Quill html

      status: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 }, // 1 active, 0 inactive

      created_by_type: { type: DataTypes.ENUM("EMPLOYEE", "SELLER"), allowNull: true },
      created_by_id: { type: DataTypes.INTEGER, allowNull: true },

      updated_by_type: { type: DataTypes.ENUM("EMPLOYEE", "SELLER"), allowNull: true },
      updated_by_id: { type: DataTypes.INTEGER, allowNull: true },

      path: {
        type: DataTypes.VIRTUAL,
        get() {
          return `${process.env.URL}public/blog/`; // ✅ change folder name for blog
        },
      },
    }
  );

  return Blog;
};

module.exports = BlogModel;
