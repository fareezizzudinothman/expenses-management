# Alpine version pinned: it must have a pg_dump that matches the Postgres server (17)
FROM node:22-alpine3.25
RUN apk add --no-cache postgresql17-client tesseract-ocr tesseract-ocr-data-eng tesseract-ocr-data-msa
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
USER node
EXPOSE 4004
CMD ["node", "src/index.js"]
