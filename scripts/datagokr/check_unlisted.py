"""금융위 값의 정확도 점검(개수·예시만 출력, 저장 없음): 정기보고서 회사(lookup.json)의 연간 값과 비교. 중복 행·빈 값·0의 모양도 본다. 인자: 재료 폴더"""
import gzip,json,csv,sys
from collections import Counter,defaultdict
S=sys.argv[1].rstrip('/')+'/'
rd=lambda n:csv.reader(gzip.open(S+n,'rt',encoding='utf-8'),delimiter='\t',quoting=csv.QUOTE_NONE)
D=json.load(open('site/data/lookup.json'));P=D['periods'];L={r[4]:r for r in D['rows'] if len(r[4])==13}
fin=defaultdict(list);it=rd('fin.tsv.gz');H=next(it);print(H)
c=Counter()
for r in it:
    c[(r[1],r[2])]+=1; fin[(r[0],r[1],r[2])].append(r)
print(c); print('통화',Counter(x[4] for v in fin.values() for x in v).most_common(5))
dup=[v for v in fin.values() if len(v)>1]; print('같은 회사·연도·구분 중복',len(dup),'/',len(fin),'값이 다름',sum(len({(x[5],x[6]) for x in v})>1 for v in dup))
for v in [v for v in dup if len({(x[5],x[6]) for x in v})>1][:6]: print('  ',[(x[1:4],x[5:]) for x in v])
z=Counter()
for v in fin.values():
    for x in v: z[('매출',('빈칸' if x[5]=='' else '0' if float(x[5])==0 else '값'),'영익',('빈칸' if x[6]=='' else '0' if float(x[6])==0 else '값'))]+=1
print(z)
def num(s): return None if s=='' else float(s)/1e6
for shift in (0,1):
    res=Counter();bad=[]
    for (cr,y,k),v in fin.items():
        if cr not in L or k not in('110','120'): continue
        r=L[cr]; f=r[5][1 if k=='110' else 0]
        try:i=P.index([int(y)-shift,0])
        except ValueError: continue
        x=max(v,key=lambda q:q[3])
        for j,n in((0,'매출'),(1,'영익')):
            a=f[j][i] if f else None; b=num(x[5+j]); m='12월' if r[8]=='12' else '비12월'
            t='DART없음' if a is None else '금융위없음' if b is None else '일치' if abs(a-b)<=max(1.01,abs(a)*0.0005) else '금융위0' if b==0 else '차이'
            res[(m,k,n,t)]+=1
            if t in('차이','금융위0') and m=='12월': bad.append((r[0],y,k,n,a,round(b,1),len(v)))
    print('--- 연도 이동',shift); [print(k,n) for k,n in sorted(res.items())]
    if not shift:
        print(len(bad)); [print('  ',b) for b in bad[::max(1,len(bad)//30)]]
        print('배수',Counter(round(b[5]/b[4],3) for b in bad if b[4]).most_common(8), '연도',Counter((b[1],b[2],b[3]) for b in bad))
A=list(rd('audit.tsv.gz'))[1:]; C=list(rd('corp.tsv.gz'))[1:]
au={r[0] for r in A}; m=defaultdict(set)
for r in C: m[r[1]].add(r[0])
hit=[a for a in au if a in m]; print('감사보고서 회사',len(au),'번호 연결',len(hit),'번호 여럿',sum(len(m[a])>1 for a in hit))
cr={k[0] for k in fin}; 
for y in('2023','2024','2025'): print(y,'재무 있음',sum(any((c,y,k) in fin for c in m[a] for k in('110','120')) for a in hit))
print('기간별 없음',sum(not any(c in cr for c in m[a]) for a in hit)); print(A[:2],C[:2])
# 재무가 연결되지 않은 회사: 번호 문제인지, 자료 자체에 없는지
nm={};mk=defaultdict(set)
for r in C: nm.setdefault(r[0],r[2]); mk[r[0]].add(r[1])
miss=[a for a in au if not any(c in cr for c in m[a])]; an={r[0]:r[2] for r in A}
print('못 이은 곳의 번호 모양',Counter(('0' if set(c)=={'0'} else str(len(c))+'자리') for a in miss for c in m[a]).most_common(5))
fc={k[0] for k in fin}; allc=set(nm); print('재무 회사',len(fc),'기본정보에 DART번호로 있는 곳',len(fc&allc),'그중 감사보고서 회사',len(fc&{c for a in au for c in m[a]}))
print('못 이은 예',[(an[a],sorted(m[a])) for a in sorted(miss)[::max(1,len(miss)//25)]])
big=sorted(((float(x[5]),k[0]) for k,v in fin.items() if k[1]=='2024' and k[2]=='120' for x in v if x[5]),reverse=True)
top=[(round(s/1e8),nm.get(c,'?'+c[:6]),c in L,bool(mk.get(c,set())&au)) for s,c in big[:60]]; print('2024 매출 큰 순',top)
