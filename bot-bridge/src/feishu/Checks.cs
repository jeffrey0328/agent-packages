using System.IO;

static class Checks
{
    internal static void Run(){
        var root=Bot.All().Single(b=>b.name=="Jokki");
        void Check(bool ok,string subject){if(!ok)throw new InvalidOperationException(subject);}
        var demo=root with {items=[new("skill","工时","登记"),new("command","周报","当周工时"),new("common","model","模型")]};
        Check(Choice.Search(demo,"/工")?.Single().Value=="/工时","local search");
        Check(Choice.Search(demo,"/周")?.Single().Value=="/周报","command search");
        Check(Choice.Search(demo,"/模型")?.Single().Value=="/model","alias");
        Check(Choice.Search(root,"/")?.Count(c=>c.Type!="folder")==root.items.Length,"discovery");
        Check(Choice.Search(root,"/model ")?.Length==root.models.Length,"model list");
        var model=root.models.First(m=>m.levels.Length>0);
        Check(Choice.Search(root,"/model "+model.providerID+"/"+model.id+"#")?.Length==model.levels.Length,"levels");
        Check(Choice.Search(root with{items=[]},"/model ")==null,"restricted model list");
        foreach(string s in new[]{"普通文字","路径/a","/周报 这周","//","/\n","/工时 "})Check(Choice.Search(demo,s)==null,"regular text");
        var popup=new MenuWindow();
        var list=Choice.Search(demo,"/")!;
        popup.Render(demo.name,list);popup.SelectRow(-1);Check(popup.Selected==list.Length-1,"up wrap");
        popup.SelectRow(popup.Selected+1);Check(popup.Selected==0,"down wrap");
        var picker=new Picker();
        var first=picker.List(root,"/m")!;
        var modelRow=first.Single(c=>c.Value=="/model");
        Check(first.Any(c=>c.Value=="/memory"),"screenshot filter");
        popup.Render(root.name,first);
        Check(picker.Pick(modelRow,"/m")==null,"opening the submenu must not insert text");
        var models=picker.List(root,"/m")!;
        popup.Render(root.name,models,picker.Section);
        Check(models.Length==root.models.Length&&models.All(c=>c.Type=="model"),"current bot models");
        Check(models[0].Value=="/model "+root.current.Split('#')[0],"current model first");
        var match=picker.List(root,"/m"+model.id)!.Single(c=>c.Value=="/model "+model.providerID+"/"+model.id);
        Check(picker.Pick(match,"/m"+model.id)=="/model "+model.providerID+"/"+model.id,"insert full provider and model");
        picker.Back();
        Check(picker.List(root,"/m")!.SequenceEqual(first),"return to original filter");
        Check(picker.Pick(first.Single(c=>c.Value=="/memory"),"/m")=="/memory","regular command");
        picker.Pick(modelRow,"/");
        Check(picker.List(root with{items=[]},"/")!.All(c=>c.Type=="folder")&&picker.Section==null,"permission change");
        var other=demo with{id="other",name="开发机器人",kind="harness",items=[
            new("skill","review","审查"),new("command","build","构建"),new("command","test","测试")]};
        foreach(var (type,entry,keyword,otherValue) in new[]{("skill","/工时","登记","/review"),("command","/周报","当周","/build")}){
            var prefix="/"+type;
            var top=picker.List(demo,prefix)!;
            var folder=top.First();
            Check(folder.Section==type&&picker.Pick(folder,prefix)==null,"open "+type+" without editing");
            var empty=picker.List(demo with{items=[]},prefix)!;
            Check(empty.Length==0&&picker.EmptyDirectory,"empty "+type);
            popup.Render(demo.name,empty,picker.Section,picker.EmptyDirectory);
            var available=picker.List(demo,prefix)!;
            Check(!picker.EmptyDirectory&&available.Single().Value==entry,"live refresh "+type);
            popup.Render(demo.name,available,picker.Section);
            Check(picker.List(demo,prefix+" missing")!.Length==0&&!picker.EmptyDirectory,"empty results "+type);
            var leaf=picker.List(demo,prefix+" "+keyword)!.Single();
            Check(picker.Pick(leaf,prefix+" "+keyword)==entry,"leaf completion "+type);
            picker.Back();
            Check(picker.List(demo,prefix)!.SequenceEqual(top),"back "+type);
            picker.Pick(folder,"/");
            var isolated=picker.List(other,"/")!;
            Check(isolated.First().Value==otherValue&&isolated.All(c=>c.Type==type&&c.Value!=entry),"isolated "+type);
            var denied=other with{permissions=[],items=[]};
            Check(picker.List(denied,"/")!.Length==0&&picker.Section==null,"revoked "+type);
        }
        Check(picker.List(root,"/skills")!.Single(c=>c.Value=="/skills").Section==null,"preserve /skills");
        popup.Close();
        File.WriteAllText(Path.Combine(Bot.Home,"check.txt"),$"{DateTime.Now:s} OK /skill /command /model: isolation, refresh, empty, search, completion, back, permissions; {models.Length} models");
    }
}
