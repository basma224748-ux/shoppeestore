FROM node:20-slim

WORKDIR /app

# Copy PocketBase files
COPY apps/pocketbase/ ./apps/pocketbase/

# Download PocketBase binary for Linux
RUN apt-get update && apt-get install -y curl unzip && \
    curl -sL https://github.com/pocketbase/pocketbase/releases/download/v0.39.8/pocketbase_0.39.8_linux_amd64.zip -o /tmp/pb.zip && \
    unzip /tmp/pb.zip -d /app/apps/pocketbase/ && \
    chmod +x /app/apps/pocketbase/pocketbase && \
    rm /tmp/pb.zip && \
    apt-get remove -y curl unzip && apt-get autoremove -y

EXPOSE 8090

CMD ["./apps/pocketbase/pocketbase", "serve", "--http=0.0.0.0:8090", "--hooksWatch=false", "--dir=./apps/pocketbase/pb_data", "--migrationsDir=./apps/pocketbase/pb_migrations", "--hooksDir=./apps/pocketbase/pb_hooks"]
