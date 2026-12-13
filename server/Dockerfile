FROM node:24-alpine

WORKDIR /app

COPY package.json ./package.json
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
RUN npm install --workspace server --include-workspace-root=false

COPY server ./server
USER node
EXPOSE 4000
CMD ["npm", "run", "dev", "--workspace", "server"]
