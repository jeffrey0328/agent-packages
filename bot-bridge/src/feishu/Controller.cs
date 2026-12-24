using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Threading;

// The navigation filter is installed only while the verified popup is visible.
// Search is driven by the Feishu editor's accessibility text, never keystrokes.
sealed class Controller:IDisposable
{
    delegate nint Navigation(int code,nint msg,nint data);
    [DllImport("user32")] static extern nint SetWindowsHookExW(int kind,Navigation callback,nint module,uint thread);
    [DllImport("user32")] static extern bool UnhookWindowsHookEx(nint hook);
    [DllImport("user32")] static extern nint CallNextHookEx(nint hook,int code,nint msg,nint data);
    [DllImport("kernel32")] static extern nint GetModuleHandleW(nint name);
    [DllImport("user32")] static extern short GetAsyncKeyState(int key);
    [DllImport("imm32")] static extern nint ImmGetContext(nint h);
    [DllImport("imm32")] static extern bool ImmReleaseContext(nint h,nint context);
    [DllImport("imm32")] static extern int ImmGetCompositionStringW(nint context,int kind,nint buffer,uint size);
    readonly Navigation navigate;
    readonly MenuWindow menu=new();
    readonly Picker picker=new();
    readonly DispatcherTimer timer=new();
    Editor? editor;
    Bot[] bots=[];
    Choice[] choices=[];
    string? draft,ignored,signature;
    nint hook,target;
    bool busy,completing;
    long refreshed,lastSeen;
    int held;
    static string status="";
    static void State(string s){
        if(s==status)return;
        status=s;
        try{
            var file=Path.Combine(Bot.Home,"status.log");
            if(File.Exists(file)&&new FileInfo(file).Length>32000)File.WriteAllText(file,"");
            File.AppendAllText(file,$"{DateTime.Now:yyyy-MM-dd HH:mm:ss} {s}\n");
        }catch{}
    }
    internal Controller(){
        navigate=OnNavigation;menu.Pick=Complete;menu.Back=Back;
        timer.Interval=TimeSpan.FromMilliseconds(85);
        timer.Tick+=(_,_)=>Tick();timer.Start();
        State("桌面菜单已启动");
    }
    static bool Composing(nint window){
        var ctx=ImmGetContext(window);
        if(ctx==0)return false;
        try{return ImmGetCompositionStringW(ctx,8,0,0)>0;}
        finally{ImmReleaseContext(window,ctx);}
    }
    nint OnNavigation(int code,nint msg,nint data){
        if(code>=0&&editor!=null&&menu.IsVisible&&target!=0&&Program.GetForegroundWindow()==editor.Window){
            int key=Marshal.ReadInt32(data);
            if(key is 13 or 27 or 38 or 40){
                if(msg==0x101&&key==held)held=0;
                if(msg==0x100&&Bot.Now-lastSeen<350&&editor.Bot.expires>Bot.Now&&editor.Target()==target&&
                    (Marshal.ReadInt32(data,8)&16)==0&&GetAsyncKeyState(16)>=0&&GetAsyncKeyState(17)>=0&&GetAsyncKeyState(18)>=0&&
                    !Composing(target)){
                    if(key!=held||key is 38 or 40){
                        held=key;
                        var origin=signature;
                        menu.Dispatcher.BeginInvoke(new Action(()=>{
                            if(origin!=signature||!menu.IsVisible||editor?.Window!=Program.GetForegroundWindow())return;
                            if(key==27)Back();
                            else if(key==13)Complete(menu.Selected);
                            else menu.SelectRow(menu.Selected+(key==38?-1:1));
                        }));
                    }
                    return 1;
                }
            }
        }
        return CallNextHookEx(hook,code,msg,data);
    }
    void Back(){
        if(picker.Section!=null){picker.Back();signature=null;choices=[];Tick();return;}
        ignored=draft;CloseMenu();State("已关闭菜单");
    }
    void CloseMenu(){
        picker.Back();
        if(hook!=0){UnhookWindowsHookEx(hook);hook=0;}
        if(menu.IsVisible)menu.Hide();
        signature=null;held=0;choices=[];target=0;
    }
    async void Complete(int index){
        if(completing||editor==null||draft==null||index<0||index>=choices.Length)return;
        var e=editor;var text=draft;var selected=choices[index];var focus=target;
        var value=picker.Pick(selected,text);
        if(value==null){
            signature=null;choices=[];Tick();
            return;
        }
        completing=true;CloseMenu();
        try{
            bool ok=await Task.Run(()=>{
                var latest=Bot.All().SingleOrDefault(b=>b.id==e.Bot.id&&b.pair==e.Bot.pair&&b.revision==e.Bot.revision);
                return latest!=null&&e.Target()==focus&&e.Complete(text,value);
            });
            if(ok)await Task.Delay(140);
            var result=await Task.Run(()=>e.Live()?Editor.Text(e.Field):null);
            ignored=result;
            State(ok&&result==value?"补全已核实，未发送":"补全未核实，已停止");
        }catch{ignored=text;State("输入区域已变化，未重试");}
        finally{completing=false;}
    }
    async void Tick(){
        if(busy||completing)return;
        busy=true;
        try{
            var window=Editor.Foreground();
            if(window==0){CloseMenu();timer.Interval=TimeSpan.FromMilliseconds(240);return;}
            var previous=editor;
            var found=await Task.Run(()=>{
                if(Bot.Now-refreshed>850){bots=Bot.All();refreshed=Bot.Now;}
                var match=Editor.Match(window,bots,previous);
                var text=match!=null?Editor.Text(match.Field):null;
                return (match,text);
            });
            if(completing)return;
            var (e,text)=found;
            if(e==null||window!=Program.GetForegroundWindow()||!e.Live()){
                CloseMenu();timer.Interval=TimeSpan.FromMilliseconds(210);return;
            }
            if(e.Identity!=previous?.Identity||e.Bot.id!=previous.Bot.id){ignored=null;CloseMenu();State("已核实机器人和私聊输入框");}
            editor=e;
            timer.Interval=TimeSpan.FromMilliseconds(75);
            if(text!=ignored)ignored=null;
            if(text==null||text==ignored||!text.StartsWith('/')){CloseMenu();return;}
            var key=e.Identity+"|"+e.Bot.revision+"|"+picker.Section+"|"+text;
            if(key!=signature){
                var list=picker.List(e.Bot,text);
                if(list==null){CloseMenu();return;}
                draft=text;choices=list;signature=key;
                menu.Render(e.Bot.name,list,picker.Section,picker.EmptyDirectory);
            }
            target=e.Target();
            if(target==0){CloseMenu();return;}
            if(!menu.IsVisible||menu.Tag is not System.Windows.Rect rect||rect!=e.Field.Current.BoundingRectangle||menu.DataContext as string!=signature){
                menu.Place(e);menu.Tag=e.Field.Current.BoundingRectangle;menu.DataContext=signature;
            }
            if(!menu.IsVisible){CloseMenu();return;}
            lastSeen=Bot.Now;
            if(hook==0)hook=SetWindowsHookExW(13,navigate,GetModuleHandleW(0),0);
            if(hook==0){CloseMenu();State("键盘交互不可用");return;}
            State(picker.Section is string group?"二级"+Choice.Caption(group)+"菜单已显示":"悬浮菜单已显示");
        }catch{CloseMenu();editor=null;State("等待可核实的输入区域");}
        finally{busy=false;}
    }
    public void Dispose(){timer.Stop();CloseMenu();}
}
