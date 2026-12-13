FROM node:22-slim

RUN apt-get update && apt-get install -y ffmpeg python3 python3-pip --no-install-recommends && rm -rf /var/lib/apt/lists/* \
    && pip3 install --upgrade --no-cache-dir yt-dlp --break-system-packages \
    && yt-dlp --version

WORKDIR /app

COPY package*.json ./

# youtube-dl-exec's postinstall fetches its own yt-dlp from the GitHub API.
# We installed yt-dlp above and always spawn it by path, so that copy is never
# used — and the API rate-limits build IPs, which fails the whole build.
ENV YOUTUBE_DL_SKIP_DOWNLOAD=true
RUN npm ci --omit=dev

COPY . .

# Keep the port the app listens on in sync with the one the image publishes;
# hosts that inject their own PORT still override this.
ENV PORT=8080
EXPOSE 8080
CMD ["node", "index.js"]
