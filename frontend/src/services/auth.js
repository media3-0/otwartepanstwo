// auth0-js 10 ships ESM + a UMD build; under webpack the UMD entry does not expose WebAuth,
// so load the ES module build explicitly (require() of it returns the module namespace)
const { WebAuth } = require("auth0-js/dist/auth0.min.esm.js");

const history = require("./history");

const ADMIN_EMAILS = process.env.ADMIN_EMAILS ? process.env.ADMIN_EMAILS.split(",") : [];
const hasAuth0Config = Boolean(process.env.AUTH0_DOMAIN && process.env.AUTH0_CLIENTID);

// AUTH0_REDIRECT is optional: without it the callback follows whatever domain the app is served from,
// so one build works under any address (the domain still has to be allowed in the Auth0 app settings).
const getRedirectUri = () => process.env.AUTH0_REDIRECT || `${window.location.origin}/callback`;

class Auth {
  constructor() {
    this.auth0 = hasAuth0Config
      ? new WebAuth({
          domain: process.env.AUTH0_DOMAIN,
          clientID: process.env.AUTH0_CLIENTID,
          redirectUri: getRedirectUri(),
          audience: `https://${process.env.AUTH0_DOMAIN}/userinfo`,
          responseType: "token id_token",
          scope: "openid email"
        })
      : null;

    this.login = this.login.bind(this);
    this.logout = this.logout.bind(this);
    this.handleAuthentication = this.handleAuthentication.bind(this);
    this.isAuthenticated = this.isAuthenticated.bind(this);
    this.email = null;
  }

  isConfigured() {
    return Boolean(this.auth0);
  }

  login() {
    if (!this.auth0) {
      return;
    }

    this.auth0.authorize();
  }

  handleAuthentication() {
    if (!this.auth0) {
      history.replace("/");
      return;
    }

    this.auth0.parseHash((err, authResult) => {
      if (authResult && authResult.accessToken && authResult.idToken) {
        this.setSession(authResult);
        history.replace("/");
      } else if (err) {
        history.replace("/");
        console.error(err);
      }
    });
  }

  setSession(authResult) {
    const expiresAt = JSON.stringify(authResult.expiresIn * 1000 + new Date().getTime());
    const email = authResult.idTokenPayload.email;

    localStorage.setItem("access_token", authResult.accessToken);
    localStorage.setItem("id_token", authResult.idToken);
    localStorage.setItem("expires_at", expiresAt);
    localStorage.setItem("email", email);
    localStorage.setItem("isAdmin", ADMIN_EMAILS.includes(email));

    history.replace("/");
  }

  logout() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("id_token");
    localStorage.removeItem("expires_at");
    localStorage.removeItem("email");
    localStorage.removeItem("isAdmin");

    history.replace("/");
  }

  isAuthenticated() {
    if (!this.auth0) {
      return false;
    }

    let expiresAt = JSON.parse(localStorage.getItem("expires_at") || "0");
    return new Date().getTime() < expiresAt;
  }

  getToken() {
    return localStorage.getItem("id_token");
  }

  getUser() {
    return { email: localStorage.getItem("email") };
  }

  isAdmin(callback) {
    const email = localStorage.getItem("email");
    return this.isAuthenticated() && ADMIN_EMAILS.includes(email);
  }
}

module.exports = Auth;
