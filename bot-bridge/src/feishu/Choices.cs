using System.Text.RegularExpressions;

record Choice(string Type,string Label,string Description,string Value)
{
    internal string? Section=>Type switch{
        "folder"=>Value[1..],
        "common" when Value=="/model"=>"model",
        _=>null
    };
    internal static string Caption(string section)=>section switch{
        "skill"=>"技能","command"=>"命令","model"=>"模型",_=>""
    };
    internal static Choice Local(Item item)=>new(item.type,"/"+item.name,item.description,"/"+item.name);
    static readonly string[] folders=["skill","command"];
    internal static Choice[]? Search(Bot b,string? text){
        if(text==null||text.Length>170||!text.StartsWith('/')||text.Any(char.IsControl))return null;
        bool Has(string a,string q)=>a.Contains(q,StringComparison.OrdinalIgnoreCase);
        if(text.StartsWith("/model ",StringComparison.OrdinalIgnoreCase)&&b.items.Any(i=>i is {type:"common",name:"model"})){
            var q=text[7..].Trim();
            var results=new List<Choice>();
            foreach(var m in b.models){
                string id=m.providerID+"/"+m.id;
                if(!Regex.IsMatch(id,@"^[a-zA-Z0-9._-]+/[a-zA-Z0-9_./:-]+$"))continue;
                var current=b.current.Split('#')[0]==id;
                if(q.StartsWith(id+"#",StringComparison.OrdinalIgnoreCase)){
                    foreach(var level in m.levels.Where(s=>Regex.IsMatch(s,"^[a-z0-9-]+$")&&Has(s,q[(id.Length+1)..])))
                        results.Add(new("level",level,m.name,"/model "+id+"#"+level));
                }else if(Has(id,q)||Has(m.name,q))
                    results.Add(new("model",m.name,(current?"当前 · ":"")+m.providerID,"/model "+id));
            }
            return results.OrderByDescending(c=>c.Value[7..]==b.current.Split('#')[0]).ToArray();
        }
        if(text[1..].Any(c=>char.IsWhiteSpace(c)||c=='/'))return null;
        var query=text[1..];
        var aliases=new Dictionary<string,string>{{"model","模型 型号 思考强度"},{"skills","技能"},{"help","帮助"},{"memory","记忆"},{"pair","配对"}};
        var browse=folders.Where(type=>b.permissions.Contains(type)&&
                (type.StartsWith(query,StringComparison.OrdinalIgnoreCase)||Caption(type).Contains(query)))
            .Select(type=>new Choice("folder","/"+type,"选择本机器人的"+Caption(type),"/"+type));
        var direct=b.items.Where(i=>Has(i.name,query)||i.type=="common"&&Has(aliases.GetValueOrDefault(i.name,""),query))
            .Select(Local);
        return browse.Concat(direct).ToArray();
    }
}

// Keep navigation separate from the Feishu draft. Only a leaf choice is inserted.
sealed class Picker
{
    string? prefix;
    internal string? Section{get;private set;}
    internal bool EmptyDirectory{get;private set;}
    internal void Back(){prefix=null;Section=null;EmptyDirectory=false;}
    internal string? Pick(Choice choice,string draft){
        if(choice.Section==null)return choice.Value;
        Section=choice.Section;
        prefix=draft;
        return null;
    }
    internal Choice[]? List(Bot bot,string draft){
        if(prefix!=null&&Section!=null&&draft.StartsWith(prefix,StringComparison.Ordinal)&&bot.permissions.Contains(Section)){
            var full="/"+Section+" ";
            var query=draft.StartsWith(full,StringComparison.OrdinalIgnoreCase)?draft[full.Length..]:draft[prefix.Length..];
            if(Section=="model"&&bot.items.Any(i=>i is {type:"common",name:"model"}))
                return Choice.Search(bot,"/model "+query);
            if(Section is "skill" or "command"){
                if(draft.Length>170||draft.Any(char.IsControl))return null;
                var available=bot.items.Where(i=>i.type==Section).ToArray();
                EmptyDirectory=available.Length==0;
                query=query.Trim();
                return available.Where(i=>i.name.Contains(query,StringComparison.OrdinalIgnoreCase)||
                    i.description.Contains(query,StringComparison.OrdinalIgnoreCase)).Select(Choice.Local).ToArray();
            }
        }
        Back();
        return Choice.Search(bot,draft);
    }
}
