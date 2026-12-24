using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;

record Item(string type,string name,string description);
record Model(string providerID,string id,string name,string[] levels);
record Pair(string chat,string proof,long at);
record Bot(int protocol,string id,string name,string profile,string kind,string scope,
    string[] permissions,Item[] items,Model[] models,string current,string revision,Pair? pair,long expires)
{
    internal static readonly string Home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Blackbean","Slash");
    internal static long Now=>DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    internal static Bot[] All(){
        var folder=Path.Combine(Home,"v1");
        if(!Directory.Exists(folder))return [];
        var result=new List<Bot>();
        foreach(var file in Directory.EnumerateFiles(folder,"*.json")){
            try{
                var info=new FileInfo(file);
                if(info.Length>2_000_000||info.Attributes.HasFlag(FileAttributes.ReparsePoint))continue;
                var b=JsonSerializer.Deserialize<Bot>(File.ReadAllText(file));
                if(b is not {protocol:1,scope:"owner-p2p",kind:"direct" or "harness"}||
                    b.id!=Path.GetFileNameWithoutExtension(file)||!Regex.IsMatch(b.id,"^[a-f0-9]{64}$")||
                    b.expires<=Now||b.expires>Now+15000||string.IsNullOrWhiteSpace(b.name)||
                    string.IsNullOrWhiteSpace(b.profile)||b.items==null||b.models==null||
                    b.items.Any(i=>!Regex.IsMatch(i.name,@"^[a-zA-Z0-9\u3400-\u9fff][a-zA-Z0-9_\u3400-\u9fff-]{0,62}$")||
                        !b.permissions.Contains(i.type=="common"?i.name:i.type)||i.type is not ("command" or "skill" or "common"))||
                    b.items.DistinctBy(i=>i.name,StringComparer.OrdinalIgnoreCase).Count()!=b.items.Length)continue;
                if(b.pair is {} p&&(!Regex.IsMatch(p.chat,"^[a-f0-9]{64}$")||
                   !Regex.IsMatch(p.proof,"^斜杠菜单配对 · [a-f0-9-]{36}$")))continue;
                result.Add(b);
            }catch{}
        }
        return result.ToArray();
    }
}
