FROM node:20-slim

WORKDIR /app

# Copy PocketBase hooks and migrations first (for caching)
COPY apps/pocketbase/pb_hooks/ ./apps/pocketbase/pb_hooks/
COPY apps/pocketbase/pb_migrations/ ./apps/pocketbase/pb_migrations/
COPY apps/pocketbase/run-pocketbase.mjs ./apps/pocketbase/

# Download PocketBase binary for Linux
RUN apt-get update && apt-get install -y curl unzip && \
    curl -sL https://github.com/pocketbase/pocketbase/releases/download/v0.39.8/pocketbase_0.39.8_linux_amd64.zip -o /tmp/pb.zip && \
    unzip /tmp/pb.zip -d /tmp/pb && \
    mv /tmp/pb/pocketbase /app/apps/pocketbase/pocketbase && \
    chmod +x /app/apps/pocketbase/pocketbase && \
    rm -rf /tmp/pb.zip /tmp/pb && \
    apt-get remove -y curl unzip && apt-get autoremove -y

# Create data directory
RUN mkdir -p /app/apps/pocketbase/pb_data

EXPOSE 8090

WORKDIR /app/apps/pocketbase

CMD ["./pocketbase", "serve", "--http=0.0.0.0:8090", "--hooksWatch=false", "--dir=./pb_data", "--migrationsDir=./pb_migrations", "--hooksDir=./pb_hooks"]
