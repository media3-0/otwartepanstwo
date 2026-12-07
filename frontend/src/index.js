const React = require("react");
const ReactDOM = require("react-dom");
const autoBind = require("react-autobind");
const { Route, Router, Link, Redirect } = require("react-router-dom");
const { Provider, observer, inject } = require("mobx-react");
const Store = require("./store");
const omit = require("lodash.omit");

const history = require("./services/history");

const Header = require("./header");
const SearchResults = require("./search-results");
const SearchRegionalResults = require("./search-regional-results");
const SearchBulletinResults = require("./search-bulletin-results");

const { Blog } = require("./blog");
const { BlogPost } = require("./blog-post");
const AdminHome = require("./admin");
const AdminArticleEdit = require("./admin-article");
const DocumentPreview = require("./document-preview");
const Subscriptions = require("./subscriptions");

require("react-table/react-table.css");
require("tachyons");
require("react-datepicker/dist/react-datepicker.css");
require("./styles.css");

const Footer = () => (
  <div className="fl w-100 pa2 mt3 bg-white">
    <footer className="ph3 w-70 center">
      <img src="/assets/footer.png" width="100%" />
    </footer>
  </div>
);

const removeTrailingSlash = ({ location }) => (
  <Redirect to={{ pathname: location.pathname.replace(/\/+$/, ""), search: location.search }} />
);

@inject("store")
@observer
class DefaultLayout extends React.Component {
  render() {
    const { content, noFooter, store } = this.props;
    const cleanProps = omit(this.props, ["store"]);
    return (
      <Route
        {...cleanProps}
        render={matchProps => (
          <div className="app sans-serif">
            <Header {...cleanProps} {...matchProps} />
            <div className="content">
              <div className="w-100 center">
                {store.apiError && <div className="api-error center">{store.apiError}</div>}
                {React.cloneElement(content, Object.assign({}, matchProps, cleanProps))}
                {!noFooter && <Footer />}
              </div>
            </div>
          </div>
        )}
      />
    );
  }
}

class App extends React.Component {
  constructor() {
    super();

    autoBind(this);

    this.store = new Store();
    this.auth = this.store.auth;
  }

  handleAuthentication(nextState) {
    if (/access_token|id_token|error/.test(nextState.location.hash)) {
      this.auth.handleAuthentication();
    }
  }

  render() {
    return (
      <Provider store={this.store}>
        <Router history={history}>
          <div>
            <Route exact={true} strict={true} path="/documents/general/" render={removeTrailingSlash} />
            <Route exact={true} strict={true} path="/documents/regional/" render={removeTrailingSlash} />
            <Route exact={true} strict={true} path="/documents/bulletin/" render={removeTrailingSlash} />
            <Route exact={true} strict={true} path="/document/general/:hash/" render={removeTrailingSlash} />
            <Route exact={true} strict={true} path="/document/regional/:hash/" render={removeTrailingSlash} />

            <DefaultLayout exact={true} path="/" content={<SearchResults />} />
            {/* <DefaultLayout exact={true} path="/articles/" content={<Blog />} /> */}
            {/* <DefaultLayout exact={true} path="/articles/:year/:month" content={<Blog />} /> */}
            {/* <DefaultLayout exact={true} path="/article/:id" content={<BlogPost />} /> */}
            <DefaultLayout exact={true} path="/documents/general" content={<SearchResults />} />
            <DefaultLayout exact={true} path="/document/general/:hash" noFooter content={<DocumentPreview />} />
            <DefaultLayout exact={true} path="/documents/regional" content={<SearchRegionalResults />} />
            <DefaultLayout
              exact={true}
              path="/document/regional/:hash"
              noFooter
              content={<DocumentPreview regional />}
            />
            <DefaultLayout exact={true} path="/documents/bulletin" content={<SearchBulletinResults />} />

            <DefaultLayout exact={true} path="/subscriptions" content={<Subscriptions />} />

            <DefaultLayout exact={true} admin path="/admin/article" content={<AdminArticleEdit />} />
            <DefaultLayout exact={true} admin path="/admin/article/:id" content={<AdminArticleEdit />} />

            <Route
              path="/callback"
              render={props => {
                this.handleAuthentication(props);
                return null;
              }}
            />
            <Route
              path="/admin"
              render={props => {
                const isAuth = this.auth.isAuthenticated();
                const isAdmin = this.auth.isAdmin();

                if (isAuth && isAdmin) {
                  return <DefaultLayout exact={true} admin path="/admin" content={<AdminHome />} {...props} />;
                } else if (!this.auth.isConfigured()) {
                  return (
                    <div className="app sans-serif">
                      <Header {...props} />
                      <div className="content">
                        <div className="w-70 p5 center">
                          <h3 className="red">Panel administratora wymaga konfiguracji logowania.</h3>
                        </div>
                      </div>
                    </div>
                  );
                } else {
                  this.auth.login();
                  return null;
                }
              }}
            />
          </div>
        </Router>
      </Provider>
    );
  }
}

ReactDOM.render(<App />, document.getElementById("app"));
