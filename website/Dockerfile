FROM nginx:stable-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html site.css site.js config.json favicon.svg favicon.ico apple-touch-icon.png /usr/share/nginx/html/
COPY assets/ /usr/share/nginx/html/assets/
