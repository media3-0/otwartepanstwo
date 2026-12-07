const { action, observable } = require("mobx");
const queryString = require("query-string");
const moment = require("moment");

const history = require("./services/history");
const Auth = require("./services/auth");
const API_URL = "/api";
const DEFAULT_HEADERS = {
  Accept: "application/json",
  "Content-Type": "application/json"
};

const jsonFetch = (url, options) =>
  fetch(url, options).then(resp => {
    const contentType = resp.headers.get("content-type") || "";

    if (!resp.ok) {
      throw new Error(`API request failed with status ${resp.status}`);
    }

    if (!contentType.includes("application/json")) {
      throw new Error("API did not return JSON");
    }

    return resp.json();
  });

const apiFetch = (path, options) => jsonFetch(`${API_URL}${path}`, options);

const authHeaders = token => Object.assign({}, DEFAULT_HEADERS, token ? { Authorization: `Bearer ${token}` } : {});

const getFetch = path =>
  apiFetch(path, {
    method: "GET",
    headers: DEFAULT_HEADERS
  });

const getSpecificFetch = (path, id) =>
  apiFetch(`${path}/${id}`, {
    method: "GET",
    headers: DEFAULT_HEADERS
  });

const addNewFetch = (path, body, token) =>
  apiFetch(path, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body)
  });

const updateFetch = (path, id, body, token) =>
  apiFetch(`${path}/${id}`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify(body)
  });

const deleteFetch = (path, id, token) =>
  apiFetch(`${path}/${id}`, {
    method: "DELETE",
    headers: authHeaders(token)
  });

const normalizeList = value => (Array.isArray(value) ? value.filter(Boolean).sort() : []);

const normalizePaginatedResponse = response => ({
  data: response && Array.isArray(response.data) ? response.data : [],
  totalPages: response && response.totalPages ? response.totalPages : 0
});

class Store {
  constructor() {
    this.auth = new Auth();
  }

  @observable
  fetching = false;
  @observable
  documents = [];
  @observable
  subscriptions = [];
  @observable
  sourceNames = [];
  @observable
  typeNames = [];
  @observable
  keywords = [];
  @observable
  publishers = [];

  @observable
  ordererNames = [];
  @observable
  ordererLocations = [];
  @observable
  ordererRegions = [];

  @observable
  totalPages = 0;

  @observable
  articles = [];
  @observable
  apiError = null;

  @action
  clearApiError() {
    this.apiError = null;
  }

  @action
  handleApiError() {
    this.apiError = "Nie udało się pobrać danych z API. Sprawdź, czy backend jest uruchomiony.";
    this.fetching = false;
  }

  @action
  fetchSubscriptions() {
    if (!this.auth.isAuthenticated()) {
      this.subscriptions = [];
      return Promise.resolve([]);
    }

    const token = this.auth.getToken();

    return apiFetch("/subscriptions", {
      method: "GET",
      headers: authHeaders(token)
    })
      .then(subscriptions => {
        this.subscriptions = Array.isArray(subscriptions) ? subscriptions : [];
      })
      .catch(() => {
        this.subscriptions = [];
      });
  }

  @action
  addSubscription(search) {
    const token = this.auth.getToken();
    this.fetching = true;
    this.clearApiError();

    apiFetch("/subscriptions", {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ search: search.search, documentSource: search.sourceName })
    })
      .then(() => {
        this.fetchSubscriptions();
        this.fetching = false;
      })
      .catch(() => this.handleApiError());
  }

  deleteSubsciption(searchPhrase) {
    const token = this.auth.getToken();
    this.fetching = true;
    this.clearApiError();

    if (searchPhrase) {
      apiFetch("/subscriptions", {
        method: "delete",
        headers: authHeaders(token),
        body: JSON.stringify({ search: searchPhrase })
      })
        .then(() => {
          this.fetching = false;
          this.subscriptions = this.subscriptions.filter(s => s.searchPhrase !== searchPhrase);
        })
        .catch(() => this.handleApiError());
    } else {
      this.fetching = false;
    }
  }

  @action
  fetchSourceNames() {
    apiFetch("/general/source-names")
      .then(sourceNames => {
        this.sourceNames = normalizeList(sourceNames);
      })
      .catch(() => {
        this.sourceNames = [];
      });
  }

  @action
  fetchRegionalSourceNames() {
    apiFetch("/regional/source-names")
      .then(sourceNames => {
        this.sourceNames = normalizeList(sourceNames);
      })
      .catch(() => {
        this.sourceNames = [];
      });
  }

  @action
  fetchRegionalKeywords() {
    apiFetch("/regional/keywords")
      .then(keywords => {
        this.keywords = normalizeList(keywords);
      })
      .catch(() => {
        this.keywords = [];
      });
  }

  @action
  fetchRegionalPublishers() {
    apiFetch("/regional/publishers")
      .then(publishers => {
        this.publishers = normalizeList(publishers);
      })
      .catch(() => {
        this.publishers = [];
      });
  }

  @action
  fetchTypeNames() {
    apiFetch("/general/type-names")
      .then(typeNames => {
        this.typeNames = normalizeList(typeNames);
      })
      .catch(() => {
        this.typeNames = [];
      });
  }

  @action
  fetchBulletinTypeNames() {
    apiFetch("/bulletin/type-names")
      .then(typeNames => {
        this.typeNames = normalizeList(typeNames);
      })
      .catch(() => {
        this.typeNames = [];
      });
  }

  @action
  fetchBulletinOrdererNames() {
    apiFetch("/bulletin/orderer-names")
      .then(names => {
        this.ordererNames = normalizeList(names);
      })
      .catch(() => {
        this.ordererNames = [];
      });
  }

  @action
  fetchBulletinOrdererLocations() {
    apiFetch("/bulletin/orderer-locations")
      .then(names => {
        this.ordererLocations = normalizeList(names);
      })
      .catch(() => {
        this.ordererLocations = [];
      });
  }

  @action
  fetchBulletinOrdererRegions() {
    apiFetch("/bulletin/orderer-regions")
      .then(names => {
        this.ordererRegions = normalizeList(names);
      })
      .catch(() => {
        this.ordererRegions = [];
      });
  }

  @action
  fetchDocuments(query) {
    const url =
      Object.entries(query).length > 0
        ? `/api/general/documents/?${queryString.stringify(query)}`
        : "/api/general/documents/";

    this.fetching = true;
    this.clearApiError();

    jsonFetch(url)
      .then(response => {
        const { data, totalPages } = normalizePaginatedResponse(response);
        this.documents = data;
        this.totalPages = totalPages;
        this.fetching = false;
      })
      .catch(() => {
        this.documents = [];
        this.totalPages = 0;
        this.handleApiError();
      });
  }

  @action
  fetchRegionalDocuments(query) {
    const url =
      Object.entries(query).length > 0
        ? `/api/regional/documents/?${queryString.stringify(query)}`
        : "/api/regional/documents/";

    this.fetching = true;
    this.clearApiError();

    jsonFetch(url)
      .then(response => {
        const { data, totalPages } = normalizePaginatedResponse(response);
        this.documents = data;
        this.totalPages = totalPages;
        this.fetching = false;
      })
      .catch(() => {
        this.documents = [];
        this.totalPages = 0;
        this.handleApiError();
      });
  }

  @action
  fetchBulletinDocuments(query) {
    const url =
      Object.entries(query).length > 0
        ? `/api/bulletin/documents/?${queryString.stringify(query)}`
        : "/api/bulletin/documents/";

    this.fetching = true;
    this.clearApiError();

    jsonFetch(url)
      .then(response => {
        const { data, totalPages } = normalizePaginatedResponse(response);
        this.documents = data;
        this.totalPages = totalPages;
        this.fetching = false;
      })
      .catch(() => {
        this.documents = [];
        this.totalPages = 0;
        this.handleApiError();
      });
  }

  @action
  getAllArticles() {
    this.clearApiError();

    getFetch("/articles")
      .then(articles => {
        this.articles = Array.isArray(articles) ? articles.sort((a, b) => new Date(b.date) - new Date(a.date)) : [];
      })
      .catch(() => {
        this.articles = [];
        this.handleApiError();
      });
  }

  @action
  getArticleById({ id }) {
    if (this.articles.some(article => article.id === id)) {
      return;
    }
    getSpecificFetch("/articles", id)
      .then(article => {
        this.articles = this.articles.concat(article);
      })
      .catch(() => this.handleApiError());
  }

  @action
  addNewArticle(data) {
    addNewFetch("/articles", Object.assign({}, data, { date: moment().format("YYYY-MM-DD") }), this.auth.getToken())
      .then(json => {
        this.articles = this.articles.concat([Object.assign({ id: json.id }, data)]);
        history.push(`/admin/article/${json.id}`);
      })
      .catch(() => this.handleApiError());
  }

  @action
  updateArticle(id, data) {
    updateFetch("/articles", id, data, this.auth.getToken())
      .then(({ id }) => {
        this.articles = this.articles.map(article => {
          if (article.id === id) {
            return Object.assign(article, data);
          }
          return article;
        });
      })
      .catch(() => {
        this.handleApiError();
      });
  }

  deleteArticle({ id }) {
    deleteFetch("/articles", id, this.auth.getToken())
      .then(() => {
        this.articles = this.articles.filter(article => article.id !== id);
      })
      .catch(() => this.handleApiError());
  }
}

module.exports = Store;
