# Runtime only; build the reviewed wheel outside this context before docker build.
FROM docker.io/library/python:3.12-slim-bookworm@sha256:632b142d1919e68b62ff253ce73cec78dc0ea7ae7809f096f50e36311ac3d0b2
LABEL org.opencontainers.image.title="Verify Live State CLI" \
      org.opencontainers.image.description="Explicit public HTTPS evidence checks; no automatic payment or retry" \
      org.opencontainers.image.source="https://github.com/creatordeskai-prog/verify-live-state" \
      org.opencontainers.image.url="https://verifylivestate.com/" \
      org.opencontainers.image.licenses="MIT"

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
# The build context contains the exact single wheel; no other source/secrets.
# No dependency resolution, network, or install hooks from other packages.
RUN --mount=type=bind,source=dist,target=/wheel,readonly --network=none \
    python -m pip install --no-index --no-deps --disable-pip-version-check --no-cache-dir /wheel/verifylivestate-*.whl
USER 65532:65532
ENTRYPOINT ["verifylivestate"]
CMD ["--help"]
