# Always-on-top gothic mini player for Windows. Drag to move, scroll for volume.
Add-Type -AssemblyName PresentationFramework
Add-Type -Namespace Native -Name Keys -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);'
[xml]$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
  WindowStyle="None" AllowsTransparency="True" Background="Transparent" Topmost="True" ShowInTaskbar="False" SizeToContent="WidthAndHeight" Opacity="0">
  <Window.Resources>
    <Style TargetType="Button">
      <Setter Property="Width" Value="34"/><Setter Property="Height" Value="34"/><Setter Property="Margin" Value="0,0,8,0"/>
      <Setter Property="Foreground" Value="#EEE6E6"/><Setter Property="Background" Value="#22FFFFFF"/><Setter Property="Cursor" Value="Hand"/>
      <Setter Property="FontFamily" Value="Segoe MDL2 Assets"/><Setter Property="FontSize" Value="13"/>
      <Setter Property="Template"><Setter.Value>
        <ControlTemplate TargetType="Button">
          <Border x:Name="b" CornerRadius="17" Background="{TemplateBinding Background}" BorderBrush="#5A1F2C" BorderThickness="1">
            <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
          </Border>
          <ControlTemplate.Triggers>
            <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="b" Property="BorderBrush" Value="#FF4D68"/><Setter TargetName="b" Property="Background" Value="#C8102E"/></Trigger>
          </ControlTemplate.Triggers>
        </ControlTemplate>
      </Setter.Value></Setter>
    </Style>
  </Window.Resources>
  <Border Margin="24" Padding="14" CornerRadius="18" BorderBrush="#7A1A2C" BorderThickness="1">
    <Border.Background><LinearGradientBrush StartPoint="0,0" EndPoint="1,1"><GradientStop Color="#FA2A0F18" Offset="0"/><GradientStop Color="#FA0A0608" Offset="0.7"/></LinearGradientBrush></Border.Background>
    <Border.Effect><DropShadowEffect Color="#C8102E" BlurRadius="24" ShadowDepth="0" Opacity="0.55"/></Border.Effect>
    <StackPanel Orientation="Horizontal">
      <Grid Width="92" Height="92" RenderTransformOrigin="0.5,0.5">
        <Grid.RenderTransform><RotateTransform x:Name="Spin"/></Grid.RenderTransform>
        <Ellipse Fill="#050505" Stroke="#4A2A32"/><Ellipse Margin="7" Stroke="#222"/><Ellipse Margin="13" Stroke="#2A2A2A"/><Ellipse Margin="19" Stroke="#222"/>
        <Ellipse Width="40" Height="40"><Ellipse.Fill><RadialGradientBrush GradientOrigin="0.35,0.3"><GradientStop Color="#E0243F" Offset="0"/><GradientStop Color="#4A000C" Offset="1"/></RadialGradientBrush></Ellipse.Fill></Ellipse>
        <TextBlock Text="B" FontFamily="Old English Text MT, Palatino Linotype" FontSize="19" Foreground="#EEE6E6" HorizontalAlignment="Center" VerticalAlignment="Center"/>
      </Grid>
      <StackPanel Width="190" Margin="16,0,8,0" VerticalAlignment="Center">
        <TextBlock x:Name="Song" FontFamily="Palatino Linotype" FontSize="16" FontWeight="Bold" Foreground="#FFFFFF" TextTrimming="CharacterEllipsis"/>
        <TextBlock x:Name="Artist" FontSize="12" Foreground="#A8949A" TextTrimming="CharacterEllipsis"/>
        <StackPanel x:Name="Bars" Orientation="Horizontal" Height="18" Margin="0,5"/>
        <StackPanel Orientation="Horizontal">
          <Button x:Name="Prev" Content="&#xE892;"/><Button x:Name="Play" Content="&#xE768;" Background="#C8102E"/><Button x:Name="Next" Content="&#xE893;"/>
        </StackPanel>
      </StackPanel>
      <Button x:Name="Close" Content="&#xE8BB;" Width="22" Height="22" FontSize="8" Margin="0" VerticalAlignment="Top"/>
    </StackPanel>
  </Border>
</Window>
'@
$win = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xaml))
$ui = @{}; 'Spin','Song','Artist','Bars','Prev','Play','Next','Close' | ForEach-Object { $ui[$_] = $win.FindName($_) }
$bars = 0..27 | ForEach-Object {
  $r = New-Object Windows.Shapes.Rectangle
  $r.Width = 4; $r.Height = 3; $r.RadiusX = 2; $r.RadiusY = 2; $r.Margin = '0,0,2,0'; $r.VerticalAlignment = 'Bottom'; $r.Fill = [Windows.Media.Brushes]::Crimson
  [void]$ui.Bars.Children.Add($r); $r
}
function Send-Key([byte]$k) { [Native.Keys]::keybd_event($k, 0, 0, [UIntPtr]::Zero); [Native.Keys]::keybd_event($k, 0, 2, [UIntPtr]::Zero) }
$ui.Prev.Add_Click({ Send-Key 0xB1 }); $ui.Play.Add_Click({ Send-Key 0xB3 }); $ui.Next.Add_Click({ Send-Key 0xB0 })
$ui.Close.Add_Click({ $win.Close() })
$win.Add_MouseLeftButtonDown({ $win.DragMove() })
$win.Add_MouseWheel({ if ($_.Delta -gt 0) { Send-Key 0xAF } else { Send-Key 0xAE } })
$win.Add_Loaded({
  $a = [Windows.SystemParameters]::WorkArea; $win.Left = $a.Right - $win.ActualWidth; $win.Top = $a.Top
  $fade = New-Object Windows.Media.Animation.DoubleAnimation(0, 1, [Windows.Duration][TimeSpan]::FromMilliseconds(600))
  $win.BeginAnimation([Windows.Window]::OpacityProperty, $fade)
})
$script:angle = 0; $script:playing = $false; $script:ticks = 0
$ui.Song.Text = 'Bleaktify'; $ui.Artist.Text = 'Waiting for Spotify'
$timer = New-Object Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(40)
$timer.Add_Tick({
  if ($script:ticks % 12 -eq 0) {
    $title = Get-Process Spotify -ErrorAction SilentlyContinue | Where-Object MainWindowTitle | Select-Object -First 1 -ExpandProperty MainWindowTitle
    $script:playing = [bool]$title -and $title -notmatch '^Spotify( Premium| Free)?$'
    if ($script:playing) {
      $parts = $title -split ' - ', 2
      if ($parts.Count -eq 2) { $ui.Artist.Text = $parts[0]; $ui.Song.Text = $parts[1] } else { $ui.Song.Text = $title; $ui.Artist.Text = '' }
    } elseif (-not $title) { $ui.Song.Text = 'Bleaktify'; $ui.Artist.Text = 'Spotify window not found' }
    $ui.Play.Content = [string][char]$(if ($script:playing) { 0xE769 } else { 0xE768 })
  }
  $script:ticks++
  if ($script:playing) { $script:angle = ($script:angle + 3) % 360; $ui.Spin.Angle = $script:angle }
  for ($i = 0; $i -lt $bars.Count; $i++) {
    $bars[$i].Height = if ($script:playing) { 4 + 14 * [Math]::Abs([Math]::Sin($script:ticks * (0.09 + ($i % 5) * 0.025) + $i)) } else { 3 }
  }
})
$timer.Start()
[void]$win.ShowDialog()
$timer.Stop()
