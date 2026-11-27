FROM node:24-alpine
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build
ARG APP
ENV APP=${APP}
CMD ["sh", "-c", "node apps/${APP}/dist/main.js"]
