# Stage 1: Build optimized release binary
FROM rust:1-slim-bookworm AS builder
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends pkg-config ca-certificates && rm -rf /var/lib/apt/lists/*

COPY Cargo.toml Cargo.lock* ./
COPY src ./src
COPY migrations ./migrations
RUN cargo build --release --locked

# Stage 2: Minimal runtime image
FROM debian:bookworm-slim
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates python3 && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/recallradar-asean /usr/local/bin/recallradar-asean
COPY deploy/start-app.sh ./deploy/start-app.sh
COPY deploy/bundled-snapshot ./deploy/bundled-snapshot
COPY scripts/activate_bundled_snapshot.py ./scripts/activate_bundled_snapshot.py
COPY frontend ./frontend
COPY sources ./sources
COPY data/asean_recalls.json ./data/asean_recalls.json
COPY scrapers ./scrapers

ENV PORT=8080
ENV RUST_LOG=info
EXPOSE 8080

CMD ["recallradar-asean"]
