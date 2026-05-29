FROM node:22-slim

RUN apt-get update && apt-get install -y ffmpeg python3 python3-pip --no-install-recommends && rm -rf /var/lib/apt/lists/* \
    && pip3 install --upgrade --no-cache-dir yt-dlp --break-system-packages \
    && yt-dlp --version

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

EXPOSE 8080
CMD ["node", "index.js"]
