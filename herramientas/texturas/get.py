import subprocess,sys,os,io
from concurrent.futures import ThreadPoolExecutor
def blob(repo,path):
    out='cache/'+repo+'/'+path
    if not os.path.exists(out):
        r=subprocess.run(['git','-C',repo,'show','HEAD:'+path],capture_output=True,timeout=120)
        if r.returncode: return None
        os.makedirs(os.path.dirname(out),exist_ok=True);open(out,'wb').write(r.stdout)
    return out
