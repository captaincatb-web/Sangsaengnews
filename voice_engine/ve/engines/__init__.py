from .base import Engine, EngineUnavailable, GenerationBlocked, Status, SynthResult  # noqa: F401


def get_engine(key: str, cfg: dict | None = None):
    if key == "typecast":
        from .typecast import TypecastEngine
        return TypecastEngine(cfg)
    if key == "edge":
        from .edge import EdgeEngine
        return EdgeEngine(cfg)
    if key == "melo":
        from .melo import MeloEngine
        return MeloEngine(cfg)
    raise KeyError(f"알 수 없는 엔진: {key}")


ENGINES = ("typecast", "edge", "melo")
