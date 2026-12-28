FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATA_DIR=/app/data

COPY package.json package-lock.json ./
COPY src/apec-template.example.json ./src/
RUN npm ci --omit=dev && npm cache clean --force

COPY migrations ./migrations
COPY seed ./seed
COPY src ./src
COPY public ./public

# Chạy bằng tài khoản thường, chỉ thư mục dữ liệu là ghi được.
RUN mkdir data && chown node:node data
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --start-interval=1s \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/ || exit 1
CMD ["node", "src/node/server.js"]
