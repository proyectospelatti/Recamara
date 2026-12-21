FROM node:24-alpine
WORKDIR /game
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787
COPY package.json ./
COPY node_modules/ws/ ./node_modules/ws/
COPY src/server.js src/map.js src/shared.js src/codec.js src/collision.js src/stone.js src/targets.js src/match.js ./src/
COPY public/index.html ./public/
USER node
EXPOSE 8787
CMD ["node", "src/server.js"]
