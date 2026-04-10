module.exports = {
    config: {
        user:     "root",
        password: "Test@1234567890",
        database: "caredrug",
        host:     "127.0.0.1",
        port:     3306,
        dialect:  "mysql",
        logging:  false,
        pool: {
            min:     0,
            max:     5,
            acquire: 30000,
            idle:    10000
        },
        quoteIdentifiers: false
    }
};


// module.exports = {
//   config: {
//     dialect: "sqlite",
//     storage: "./database.sqlite",
//     logging: false,
//     pool: {
//       min: 0,
//       max: 5,
//       acquire: 30000,
//       idle: 10000
//     }
//   }
// };