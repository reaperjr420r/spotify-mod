# Always-on-top mini player for Windows. Drag to move, x to close.
Add-Type -AssemblyName PresentationFramework
Add-Type -Namespace Native -Name Keys -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);'
[xml]$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
  WindowStyle="None" AllowsTransparency="True" Background="Transparent" Topmost="True" ShowInTaskbar="False" SizeToContent="WidthAndHeight">
  <Border Background="#F215141D" CornerRadius="40" Padding="8">
    <StackPanel Orientation="Horizontal">
      <Grid x:Name="Disc" Width="64" Height="64" RenderTransformOrigin="0.5,0.5">
        <Grid.RenderTransform><RotateTransform x:Name="Spin"/></Grid.RenderTransform>
        <Ellipse Fill="#050505" Stroke="#555"/><Ellipse Margin="10" Stroke="#333"/>
        <Ellipse Width="24" Height="24" Fill="#A78BFA"/><Ellipse Width="6" Height="6" Fill="#000" Margin="0,0,0,12"/>
      </Grid>
      <StackPanel Margin="10,0" VerticalAlignment="Center">
        <TextBlock x:Name="Song" Width="160" Foreground="White" TextTrimming="CharacterEllipsis"/>
        <StackPanel Orientation="Horizontal" Margin="0,4,0,0">
          <Button x:Name="Prev" Content="&#x23EE;" Width="34"/><Button x:Name="Play" Content="&#x23EF;" Width="34" Margin="4,0"/><Button x:Name="Next" Content="&#x23ED;" Width="34"/>
        </StackPanel>
      </StackPanel>
      <Button x:Name="Close" Content="x" Width="20" Height="20" VerticalAlignment="Top"/>
    </StackPanel>
  </Border>
</Window>
'@
$win = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xaml))
$ui = @{}; 'Spin','Song','Prev','Play','Next','Close' | ForEach-Object { $ui[$_] = $win.FindName($_) }
function Send-Key([byte]$k) { [Native.Keys]::keybd_event($k, 0, 0, [UIntPtr]::Zero); [Native.Keys]::keybd_event($k, 0, 2, [UIntPtr]::Zero) }
$ui.Prev.Add_Click({ Send-Key 0xB1 }); $ui.Play.Add_Click({ Send-Key 0xB3 }); $ui.Next.Add_Click({ Send-Key 0xB0 })
$ui.Close.Add_Click({ $win.Close() })
$win.Add_MouseLeftButtonDown({ $win.DragMove() })
$win.Add_Loaded({ $a = [Windows.SystemParameters]::WorkArea; $win.Left = $a.Right - $win.ActualWidth - 12; $win.Top = $a.Top + 12 })
$script:angle = 0; $script:playing = $false; $script:ticks = 0
$timer = New-Object Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(40)
$timer.Add_Tick({
  if ($script:ticks % 25 -eq 0) {
    $title = Get-Process Spotify -ErrorAction SilentlyContinue | Where-Object MainWindowTitle | Select-Object -First 1 -ExpandProperty MainWindowTitle
    $script:playing = [bool]$title -and $title -notmatch '^Spotify( Premium| Free)?$'
    $ui.Song.Text = if ($script:playing) { $title } elseif ($title) { 'Paused' } else { 'Spotify window not found' }
  }
  $script:ticks++
  if ($script:playing) { $script:angle = ($script:angle + 3) % 360; $ui.Spin.Angle = $script:angle }
})
$timer.Start()
[void]$win.ShowDialog()
$timer.Stop()
