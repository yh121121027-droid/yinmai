import subprocess, time, sys, urllib.request, json
p = subprocess.Popen([sys.executable, "server.py", "8791"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
time.sleep(2.5)
def g(u):
    with urllib.request.urlopen("http://127.0.0.1:8791" + u, timeout=10) as r:
        return json.loads(r.read().decode("utf-8"))
print("health", g("/health"))
s = g("/search?q=fusion&limit=5")
print("search", [x["title"][:60] for x in s[:3]])
wid = s[0]["id"]
print("work", g("/work?id=" + wid)["year"])
print("refs", len(g("/refs?id=" + wid + "&limit=50")), "cites", len(g("/cites?id=" + wid + "&limit=50")), "sims", len(g("/sims?id=" + wid)), "expand", len(g("/expand?id=" + wid)))
p.terminate()
