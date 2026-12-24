using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Automation;
using A=System.Windows.Automation.AutomationElement;
using static Program;

record Editor(Bot Bot,nint Window,A Field,A Header,A Document,string Identity)
{
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(nint h,out int pid);
    [DllImport("user32")] static extern nint GetAncestor(nint h,int mode);
    [DllImport("user32")] static extern bool GetGUIThreadInfo(uint tid,ref Gui info);
    [StructLayout(LayoutKind.Sequential)] struct Gui{
        public int cbSize,flags;
        public nint active,focus,capture,menu,move,caret;
        public int x,y,right,bottom;
    }
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern bool PostMessage(nint h,uint msg,nint w,nint l);
    internal static bool IsChat(A a){
        if(a.Current.IsPassword||a.Current.IsOffscreen||!a.Current.ClassName.Contains("editor-kit-container"))return false;
        var editor=false;
        for(A? node=a;node!=null&&node.Current.ControlType!=ControlType.Document;node=Parent(node)){
            var classes=node.Current.ClassName.Split(' ');
            if(classes.Contains("lark__editor--chat"))editor=true;
            if(classes.Contains("p2pChat"))return editor;
        }
        return false;
    }
    internal static string? Text(A a){
        if(!a.TryGetCurrentPattern(TextPattern.Pattern,out var pattern))return null;
        return ((TextPattern)pattern).DocumentRange.GetText(200).TrimEnd('\r','\n','\u200b');
    }
    internal static nint Foreground(){
        var h=GetForegroundWindow();
        if(h==0||IsIconic(h)||GetWindowThreadProcessId(h,out var pid)==0)return 0;
        using var p=Process.GetProcessById(pid);
        return p.ProcessName.Equals("Feishu",StringComparison.OrdinalIgnoreCase)?h:0;
    }
    internal bool Live(){
        return Window==GetForegroundWindow()&&Bot.expires>Bot.Now&&Field.Current.HasKeyboardFocus&&
            !Field.Current.IsOffscreen&&!Field.Current.IsPassword&&!Header.Current.IsOffscreen&&
            Header.Current.Name==Bot.profile&&Header.Current.ClassName.Contains("chatWindow__statusIconBtn")&&
            Key(Field)==Identity&&Window==GetForegroundWindow();
    }
    internal static Editor? Match(nint window,Bot[] bots,Editor? last){
        if(window==0||bots.Length==0)return null;
        var field=A.FocusedElement;
        if(field==null||!field.Current.HasKeyboardFocus||field.Current.IsOffscreen||field.Current.IsPassword)return null;
        var key=Key(field);
        if(last!=null&&last.Window==window&&last.Identity==key){
            var update=bots.SingleOrDefault(b=>b.id==last.Bot.id&&b.pair==last.Bot.pair&&b.profile==last.Bot.profile&&b.name==last.Bot.name);
            if(update!=null){
                var next=last with {Bot=update};
                if(next.Live())return next;
            }
        }
        if(!IsChat(field))return null;
        A? doc=field;
        while(doc!=null&&doc.Current.ControlType!=ControlType.Document)doc=Parent(doc);
        if(doc==null||doc.Current.IsOffscreen||!Key(doc).StartsWith("42."))return null;
        var parent=doc;
        while(parent!=null&&parent.Current.NativeWindowHandle==0)parent=Parent(parent);
        if(parent==null||GetAncestor(parent.Current.NativeWindowHandle,2)!=window)return null;
        var matches=new List<Editor>();
        foreach(var b in bots){
            if(b.pair==null)continue;
            var header=Find(doc,b.profile,ControlType.Button);
            if(header==null||!header.Current.ClassName.Contains("chatWindow__statusIconBtn")||
                Find(doc,b.name,ControlType.Text)==null||Find(doc,b.pair.proof,ControlType.Text)==null)continue;
            var match=new Editor(b,window,field,header,doc,key);
            if(match.Live())matches.Add(match);
        }
        return matches.Count==1?matches[0]:null;
    }
    internal nint Target(){
        var thread=GetWindowThreadProcessId(Window,out var pid);
        var gui=new Gui{cbSize=Marshal.SizeOf<Gui>()};
        if(!GetGUIThreadInfo(thread,ref gui)||gui.active!=Window||gui.focus==0||
            GetAncestor(gui.focus,2)!=Window||GetWindowThreadProcessId(gui.focus,out var owner)==0||owner!=pid)return 0;
        return gui.focus;
    }
    internal bool Complete(string draft,string value){
        if(!value.StartsWith('/')||value.IndexOfAny(['\r','\n','\t','\0'])>=0||!Live()||Text(Field)!=draft)return false;
        var target=Target();
        if(target==0)return false;
        var suffix=value;
        if(value.StartsWith(draft,StringComparison.Ordinal))suffix=value[draft.Length..];
        else {
            var text=(TextPattern)Field.GetCurrentPattern(TextPattern.Pattern);
            var range=text.DocumentRange;
            if(range.GetText(200).TrimEnd('\r','\n','\u200b')!=draft)return false;
            range.Select();
            var selection=text.GetSelection();
            if(selection.Length!=1||selection[0].GetText(200)!=draft)return false;
        }
        if(!Live()||Target()!=target||Text(Field)!=draft)return false;
        foreach(char c in suffix){
            if(GetForegroundWindow()!=Window||Target()!=target||!PostMessage(target,0x102,c,1))return false;
        }
        return true;
    }
}
