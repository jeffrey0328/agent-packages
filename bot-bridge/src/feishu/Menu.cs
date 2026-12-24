using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Shapes;

sealed class MenuWindow:Window
{
    [DllImport("user32",EntryPoint="GetWindowLongW")] static extern int GetStyle(nint h,int index);
    [DllImport("user32",EntryPoint="SetWindowLongW")] static extern int SetStyle(nint h,int index,int style);
    [DllImport("user32")] static extern uint GetDpiForWindow(nint h);
    [DllImport("user32")] static extern bool SetWindowPos(nint h,nint after,int x,int y,int width,int height,uint flags);
    readonly StackPanel rows=new();
    readonly ScrollViewer scroll=new(){VerticalScrollBarVisibility=ScrollBarVisibility.Auto,Focusable=false};
    readonly List<Border> buttons=[];
    readonly TextBlock title=Text("",13,"#333D50",true),count=Text("");
    readonly TextBlock esc=Text("Esc  关闭"),keys=Text(""),back=Text("‹  返回",13,"#1555C1",true);
    Choice[] entries=[];
    readonly nint handle;
    internal Action<int>? Pick;
    internal Action? Back;
    internal int Selected{get;private set;}
    static SolidColorBrush ColorOf(string hex)=>new((Color)ColorConverter.ConvertFromString(hex));
    static TextBlock Text(string s,double size=12,string color="#606B7A",bool bold=false)=>new(){
        Text=s,FontSize=size,Foreground=ColorOf(color),FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal,
        VerticalAlignment=VerticalAlignment.Center,TextTrimming=TextTrimming.CharacterEllipsis
    };
    internal MenuWindow(){
        WindowStyle=WindowStyle.None; ResizeMode=ResizeMode.NoResize; ShowActivated=false;
        ShowInTaskbar=false; AllowsTransparency=true; Background=Brushes.Transparent;
        Topmost=true; Focusable=false; FontFamily=new FontFamily("Segoe UI, Microsoft YaHei UI");
        UseLayoutRounding=true;
        var panel=new DockPanel();
        var top=new DockPanel{Height=44,Margin=new Thickness(14,0,14,0)};
        DockPanel.SetDock(count,Dock.Right);top.Children.Add(count);
        back.Padding=new Thickness(0,9,12,9);back.Cursor=System.Windows.Input.Cursors.Hand;
        back.MouseLeftButtonDown+=(_,e)=>{e.Handled=true;Back?.Invoke();};
        top.Children.Add(back);
        var badge=new Border{Background=ColorOf("#FFDED1"),Width=24,Height=24,CornerRadius=new CornerRadius(12),Margin=new Thickness(0,0,7,0),
            Child=new System.Windows.Shapes.Path{Stroke=ColorOf("#7F321D"),StrokeThickness=1.4,HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center,
            Data=Geometry.Parse("M8 1V4 M6 1H10 M2 7Q2 4 5 4H11Q14 4 14 7V12Q14 15 11 15H5Q2 15 2 12Z M0 8V11 M16 8V11 M6 8V10 M10 8V10 M7 12H9")}};
        top.Children.Add(badge);top.Children.Add(title);
        DockPanel.SetDock(top,Dock.Top);panel.Children.Add(top);
        var footer=new DockPanel{Height=37,Margin=new Thickness(14,0,14,0)};
        DockPanel.SetDock(esc,Dock.Right);footer.Children.Add(esc);
        footer.Children.Add(keys);
        DockPanel.SetDock(footer,Dock.Bottom);panel.Children.Add(footer);
        scroll.Content=rows;scroll.Padding=new Thickness(6,1,6,5);
        panel.Children.Add(new Border{Child=scroll,BorderBrush=ColorOf("#EDF0F5"),BorderThickness=new Thickness(0,1,0,1)});
        Content=new Border{Background=Brushes.White,BorderBrush=ColorOf("#D9E0EB"),BorderThickness=new Thickness(1),CornerRadius=new CornerRadius(13),Child=panel,
            Margin=new Thickness(9),Effect=new System.Windows.Media.Effects.DropShadowEffect{BlurRadius=16,ShadowDepth=3,Opacity=.14}};
        handle=new WindowInteropHelper(this).EnsureHandle();
        SetStyle(handle,-20,GetStyle(handle,-20)|0x08000000|0x80);
    }
    internal void SelectRow(int index,bool reveal=true){
        if(buttons.Count==0)return;
        Selected=(index+buttons.Count)%buttons.Count;
        keys.Text="↑  ↓  选择       Enter  "+(entries[Selected].Section is string group?"选择"+Choice.Caption(group):"填入");
        for(int i=0;i<buttons.Count;i++){
            var on=i==Selected;
            buttons[i].Background=on?ColorOf("#EAF2FF"):Brushes.Transparent;
            var row=(DockPanel)buttons[i].Child;
            row.Children[0].Visibility=on||entries[i].Section!=null?Visibility.Visible:Visibility.Hidden;
            ((TextBlock)row.Children[2]).Foreground=ColorOf(on?"#1555C1":"#1F2329");
        }
        if(reveal)buttons[Selected].BringIntoView();
    }
    internal void Render(string bot,Choice[] list,string? section=null,bool emptyDirectory=false){
        bool nested=section!=null;
        entries=list;
        back.Visibility=nested?Visibility.Visible:Visibility.Collapsed;
        esc.Text=nested?"Esc  返回":"Esc  关闭";
        keys.Text="";
        title.Text=section!=null?bot+"  /  选择"+Choice.Caption(section):bot;
        count.Text=list.Length+(section switch{"skill"=>" 个技能","command"=>" 条命令","model"=>" 个型号",_=>" 项可用操作"});
        buttons.Clear();rows.Children.Clear();scroll.ScrollToTop();
        string group="";
        foreach(var c in list){
            if(c.Type!=group){
                group=c.Type;
                string label=group switch{"folder"=>"分类浏览","skill"=>"技能   skill/","command"=>"命令   command/","model"=>"输入关键词筛选  ·  选定后可加 # 选择思考强度","level"=>"思考强度",_=>"通用操作"};
                if(group==section&&group is "skill" or "command")label+="    ·    输入关键词筛选";
                var heading=Text(label);heading.Height=30;heading.Margin=new Thickness(8,0,0,0);rows.Children.Add(heading);
            }
            var row=new DockPanel{Margin=new Thickness(9,0,9,0)};
            var arrow=Text(c.Section!=null?"›":"↵",c.Section!=null?21:16,"#235ECB");DockPanel.SetDock(arrow,Dock.Right);row.Children.Add(arrow);
            var (symbol,bg,fg)=(c.Section??c.Type) switch{
                "skill"=>("✧","#E8F5F0","#14705C"),"command"=>(">_","#EFEAFF","#6950B7"),"model"=>("◇","#EDF2FB","#486799"),
                _=>(c.Label switch{"/model"=>"◇","/skills"=>"✧","/memory"=>"☰","/help"=>"?","/pair"=>"⇄",_=>"›"},"#EDF2FB","#486799")};
            var glyph=Text(symbol,15,fg,true);glyph.HorizontalAlignment=HorizontalAlignment.Center;
            row.Children.Add(new Border{Child=glyph,Width=28,Height=28,CornerRadius=new CornerRadius(7),Background=ColorOf(bg),Margin=new Thickness(0,0,10,0)});
            var name=Text(c.Label,14,"#1F2329",true);name.MinWidth=84;name.MaxWidth=c.Type=="model"?230:150;name.Margin=new Thickness(0,0,8,0);
            row.Children.Add(name);row.Children.Add(Text(c.Description));
            var button=new Border{Child=row,Height=40,CornerRadius=new CornerRadius(7),Cursor=System.Windows.Input.Cursors.Hand};
            int index=buttons.Count;
            button.MouseMove+=(_,_)=>{if(index!=Selected)SelectRow(index,false);};
            button.MouseLeftButtonDown+=(_,e)=>{e.Handled=true;Pick?.Invoke(index);};
            buttons.Add(button);rows.Children.Add(button);
        }
        if(list.Length==0){
            var empty=Text(emptyDirectory&&section!=null?$"当前机器人的 {section}/ 目录还没有可用{Choice.Caption(section)}":"没有匹配项，试试其他关键词",13);
            empty.HorizontalAlignment=HorizontalAlignment.Center;empty.Height=56;rows.Children.Add(empty);
        }
        SelectRow(0,false);
    }
    internal void Place(Editor e){
        var r=e.Field.Current.BoundingRectangle;
        var doc=e.Document.Current.BoundingRectangle;
        double scale=GetDpiForWindow(e.Window)/96d;
        var width=Math.Min(465,doc.Width/scale-30);
        var height=Math.Min((r.Top-doc.Top)/scale-26,Math.Min(388,rows.Children.Cast<FrameworkElement>().Sum(x=>x.Height)+6)+85);
        if(width<280||height<140){Hide();return;}
        Width=width+18;Height=height+18;
        var x=Math.Min(r.Left-20*scale,doc.Right-(width+18)*scale);
        var y=r.Top-(height+30)*scale;
        SetWindowPos(handle,-1,(int)x,(int)y,(int)(Width*scale),(int)(Height*scale),0x10);
        if(!IsVisible)Show();
    }
}
