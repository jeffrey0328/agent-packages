using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Automation;
using A=System.Windows.Automation.AutomationElement;

static class Program
{
    [DllImport("user32")] internal static extern bool SetProcessDpiAwarenessContext(nint context);
    [DllImport("user32")] internal static extern nint GetForegroundWindow();
    [DllImport("user32")] internal static extern bool IsIconic(nint window);
    internal static A? Find(A root,string name,ControlType role){
        var candidates=root.FindAll(TreeScope.Descendants,new AndCondition(
            new PropertyCondition(A.NameProperty,name),new PropertyCondition(A.ControlTypeProperty,role),
            new PropertyCondition(A.IsOffscreenProperty,false),new PropertyCondition(A.IsPasswordProperty,false)));
        return candidates.Count==1?candidates[0]:null;
    }
    internal static A? Parent(A a)=>TreeWalker.RawViewWalker.GetParent(a);
    internal static string Key(A a)=>string.Join(".",a.GetRuntimeId());
    static string Shape(A a){
        var c=a.Current;
        return $"{Key(a)} {c.ControlType.ProgrammaticName} class={c.ClassName} bounds={c.BoundingRectangle} focusable={c.IsKeyboardFocusable} focused={c.HasKeyboardFocus} value={a.TryGetCurrentPattern(ValuePattern.Pattern,out _)} text={a.TryGetCurrentPattern(TextPattern.Pattern,out _)}";
    }
    static void Probe(){
        var lines=new List<string>();
        foreach(var b in Bot.All()){
            lines.Add($"registry={b.name} paired={b.pair!=null}");
            foreach(var p in Process.GetProcessesByName("Feishu"))using(p){
                var h=p.MainWindowHandle;
                if(h==0||IsIconic(h))continue;
                var root=A.FromHandle(h);
                var profile=Find(root,b.profile,ControlType.Button);
                if(profile==null)continue;
                var doc=Parent(profile);
                while(doc!=null&&doc.Current.ControlType!=ControlType.Document)doc=Parent(doc);
                if(doc==null)continue;
                var proof=b.pair==null?null:Find(doc,b.pair.proof,ControlType.Text);
                lines.Add($"proof={proof!=null} name={Find(doc,b.name,ControlType.Text)!=null} foreground={h==GetForegroundWindow()}");
                if(proof==null)continue;
                lines.Add("profile "+Shape(profile));
                lines.Add("receipt "+Shape(proof));
                lines.Add("document "+Shape(doc));
                var anchor=Find(doc,"发送给 "+b.name,ControlType.Text);
                for(var a=anchor;a!=null&&!A.Equals(a,doc);a=Parent(a))lines.Add("editor "+Shape(a));
                foreach(A a in doc.FindAll(TreeScope.Descendants,new AndCondition(new PropertyCondition(A.IsKeyboardFocusableProperty,true),new PropertyCondition(A.IsOffscreenProperty,false),new PropertyCondition(A.IsPasswordProperty,false)))){
                    if(a.Current.ClassName.Contains("editor-kit-container")){
                        var text=Editor.Text(a);
                        lines.Add($"editor range: placeholder={text=="发送给 "+b.name} empty={text==""} slash={text=="/"} slashPrefix={text?.StartsWith('/')} editParent={Editor.IsChat(a)}");
                    }
                    if(a.Current.BoundingRectangle.Top>doc.Current.BoundingRectangle.Top+doc.Current.BoundingRectangle.Height*.65)lines.Add("focus "+Shape(a));
                }
            }
        }
        var match=Editor.Match(Editor.Foreground(),Bot.All(),null);
        lines.Add($"matched={match!=null} destination={match?.Target()!=0&&match!=null}");
        File.WriteAllLines(Path.Combine(Bot.Home,"probe.txt"),lines);
    }
    [STAThread] static void Main(string[] args){
        SetProcessDpiAwarenessContext(-4);
        Directory.CreateDirectory(Bot.Home);
        if(args.Contains("--probe")){Probe();return;}
        if(args.Contains("--check")){Checks.Run();return;}
        using var mutex=new Mutex(true,@"Local\Blackbean.Slash.v1",out bool first);
        if(!first)return;
        var app=new System.Windows.Application{ShutdownMode=System.Windows.ShutdownMode.OnExplicitShutdown};
        using var controller=new Controller();
        app.Run();
    }
}
