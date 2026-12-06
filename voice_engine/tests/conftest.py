import os

# 가짜 서버(127.0.0.1)로 가는 요청이 프록시를 타지 않게 한다
os.environ["NO_PROXY"] = os.environ["no_proxy"] = "127.0.0.1,localhost"
