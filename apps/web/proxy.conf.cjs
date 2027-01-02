const API = { target: 'https://localhost:3000', secure: false, changeOrigin: true };

/** Page loads and reloads (which ask for HTML) belong to the app; only data calls go to the API. */
function bypass(request) {
  if (request.headers.accept?.includes('text/html')) {
    return '/index.html';
  }
  return undefined;
}

module.exports = {
  '/auth': { ...API, bypass },
  '/customers': { ...API, bypass },
  '/inventory': { ...API, bypass },
  '/orders': { ...API, bypass },
  '/payments': { ...API, bypass },
  '/health': { ...API, bypass },
  '/ws': { ...API, ws: true },
};
