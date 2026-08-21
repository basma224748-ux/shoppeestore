FROM debian:bookworm-slim

RUN apt-get update && \
    apt-get install -y curl unzip ca-certificates && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /pb

# Download PocketBase binary
RUN curl -sL https://github.com/pocketbase/pocketbase/releases/download/v0.39.8/pocketbase_0.39.8_linux_amd64.zip -o /tmp/pb.zip && \
    unzip /tmp/pb.zip -d /tmp/pb && \
    mv /tmp/pb/pocketbase /pb/pocketbase && \
    chmod +x /pb/pocketbase && \
    rm -rf /tmp/pb.zip /tmp/pb && \
    apt-get remove -y curl unzip && apt-get autoremove -y

# Copy hooks and migrations
COPY apps/pocketbase/pb_hooks/ ./pb_hooks/
COPY apps/pocketbase/pb_migrations/ ./pb_migrations/

# Create data dir
RUN mkdir -p /pb/pb_data

EXPOSE 8090

CMD ["./pocketbase", "serve", "--http=0.0.0.0:8090", "--hooksWatch=false"]
