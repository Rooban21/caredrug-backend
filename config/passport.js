const GoogleStrategy = require('passport-google-oauth20').Strategy;
var LocalStrategy = require("passport-local").Strategy;
var bcrypt = require("bcrypt");
const JwtStrategy = require("passport-jwt").Strategy;
const ExtractJwt = require("passport-jwt").ExtractJwt;
const MODELS = require('../app/models');
const User = MODELS.users;
const Employee = MODELS.employee;

const env = require("dotenv");
env.config();
const Sequelize = require("sequelize");
const Op = Sequelize.Op;
const saltRounds = 10;

const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

const randomText = (length) => {
    var result = '';
    var characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var charactersLength = characters.length;
    for (var i = 0; i < length; i++) {
        result += characters.charAt(Math.floor(Math.random() * charactersLength));
    }
    return result;
};


module.exports = (passport) => {

    // ── JWT Strategy ────────────────────────────────────────────────────────
    let jwtOptions = {
        jwtFromRequest: ExtractJwt.fromHeader("authorization"),
        secretOrKey: process.env.SECRET_KEY,
    };

    passport.use(
        new JwtStrategy(jwtOptions, (jwt_payload, done) => {
            console.log(jwt_payload, "payload");
            User.findByPk(jwt_payload.id)
                .then((user) => {
                    if (user) return done(null, user);
                    return done(null, false);
                })
                .catch((err) => done(err, false));
        })
    );


    // ── User Registration ────────────────────────────────────────────────────
    passport.use('local-signup', new LocalStrategy({
        usernameField: 'email',
        passwordField: 'password',
        passReqToCallback: true
    }, async (req, email, password, done) => {
        try {
            console.log('Starting registration process...');

            if (!strongPassword.test(password)) {
                console.error('Weak password');
                return done(null, false, {
                    status: 0,
                    message: 'Password must be at least 8 characters long, contain one uppercase letter, one lowercase letter, one digit, and one special character.'
                });
            }

            const existingUser = await User.findOne({ where: { email } });
            if (existingUser) {
                console.error('Email already taken:', email);
                return done(null, false, { status: 0, message: 'Email already taken' });
            }

            const existingPhoneUser = await User.findOne({ where: { phone: req.body.phone } });
            if (existingPhoneUser) {
                console.error('Mobile number already taken:', req.body.phone);
                return done(null, false, { status: 0, message: 'Mobile number already taken' });
            }

            const hash = await bcrypt.hash(password, saltRounds);
            const otp = Math.floor(1000 + Math.random() * 9000);

            const newUser = await User.create({
                email,
                firstname: req.body.firstname,
                lastname: req.body.lastname,
                phone: req.body.phone,
                role: req.body.role,
                is_admin: req.body.is_admin,
                password: hash,
                code: otp,
                address: req.body.address || '',
                verification_token: randomText(25),
                postalcode: req.body.postalcode || '',
                city: req.body.city || '',
                state: req.body.state || '',
                country: req.body.country || '',
            });

            console.log('User created successfully:', newUser);
            return done(null, newUser);
        } catch (err) {
            console.error('Error during registration:', err);
            return done(null, false, { status: 0, message: 'Internal server error' });
        }
    }));


    // ── User Login ───────────────────────────────────────────────────────────
    passport.use('local-login', new LocalStrategy({
        usernameField: 'email',
        passwordField: 'password',
        passReqToCallback: true,
    }, async (req, email, password, done) => {
        try {
            console.log('Searching for user with email or phone:', email);
            const user = await User.findOne({
                where: {
                    [Op.or]: [{ email }, { phone: email }]
                }
            });

            if (!user) {
                console.log('User not found:', email);
                return done(null, false, { message: 'Mobile Number (or) Email Not Registered' });
            }

            const isPasswordValid = bcrypt.compareSync(password, user.password);
            if (!isPasswordValid) {
                console.log('Incorrect password for user:', email);
                return done(null, false, { message: 'Incorrect password.' });
            }

            console.log('User authenticated successfully:', user.toJSON());
            return done(null, user);
        } catch (err) {
            console.error('Error during user login:', err);
            return done(err, null);
        }
    }));


    // ── Admin / Employee Login ───────────────────────────────────────────────
    passport.use('local-login-admin', new LocalStrategy({
        usernameField: 'email',
        passwordField: 'password',
        passReqToCallback: true
    }, async (req, email, password, done) => {
        try {
            const loginValue = (email || '').trim();

            const emp = await Employee.findOne({
                where: {
                    [Op.or]: [{ email: loginValue }, { phone: loginValue }]
                }
            });

            if (!emp) {
                return done(null, false, { message: 'Employee not found.' });
            }

            if (Number(emp.status) === 0) {
                return done(null, false, { message: 'Your account is inactive.' });
            }

            const isPasswordValid = await bcrypt.compare(password, emp.password || '');
            if (!isPasswordValid) {
                return done(null, false, { message: 'Incorrect password.' });
            }

            emp.setDataValue('loginType', 'EMPLOYEE');
            return done(null, emp);

        } catch (err) {
            console.error('Error during admin login:', err);
            return done(err);
        }
    }));


    // ── Google OAuth Signup ──────────────────────────────────────────────────
    passport.use('google-signup', new GoogleStrategy({
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: "http://localhost:3000/",
    }, async (accessToken, refreshToken, profile, done) => {
        try {
            const existingUser = await User.findOne({ where: { googleId: profile.id } });
            if (existingUser) {
                return done(null, existingUser);
            }

            const newUser = await User.create({
                googleId: profile.id,
                firstname: profile.name.givenName,
                lastname: profile.name.familyName,
                email: profile.emails[0].value,
            });

            return done(null, newUser);
        } catch (err) {
            return done(err, null);
        }
    }));

};