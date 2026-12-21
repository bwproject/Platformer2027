using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

[InitializeOnLoad]
public static class PlatformerSceneSetup
{
    private const string ScenePath = "Assets/Scenes/Platformer.unity";
    private const string ArtPath = "Assets/Art";

    static PlatformerSceneSetup()
    {
        EditorApplication.delayCall += EnsureScene;
    }

    private static void EnsureScene()
    {
        if (EditorApplication.isPlayingOrWillChangePlaymode || File.Exists(ScenePath)) return;

        Directory.CreateDirectory("Assets/Scenes");
        Directory.CreateDirectory(ArtPath);

        Sprite white = CreateSprite("White.png", Color.white);
        Sprite playerSprite = CreateSprite("Player.png", new Color(0.95f, 0.58f, 0.28f));
        Sprite platformSprite = CreateSprite("Platform.png", new Color(0.22f, 0.31f, 0.39f));
        Sprite coinSprite = CreateSprite("Collectible.png", new Color(1f, 0.82f, 0.2f));

        Scene scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        scene.name = "Platformer";

        Camera camera = new GameObject("Main Camera").AddComponent<Camera>();
        camera.tag = "MainCamera";
        camera.orthographic = true;
        camera.orthographicSize = 5.2f;
        camera.backgroundColor = new Color(0.09f, 0.13f, 0.2f);
        camera.transform.position = new Vector3(2f, 1f, -10f);
        camera.gameObject.AddComponent<AudioListener>();

        CreatePlatform("Ground", new Vector2(2f, -2.4f), new Vector2(32f, 1f), platformSprite);
        CreatePlatform("Platform - Low", new Vector2(3f, -0.5f), new Vector2(4f, 0.45f), platformSprite);
        CreatePlatform("Platform - Mid", new Vector2(8f, 1.1f), new Vector2(3.5f, 0.45f), platformSprite);
        CreatePlatform("Platform - High", new Vector2(13f, 2.7f), new Vector2(3.5f, 0.45f), platformSprite);
        CreatePlatform("Platform - Far", new Vector2(18f, 0.7f), new Vector2(4f, 0.45f), platformSprite);
        CreatePlatform("Platform - Finish", new Vector2(24f, 2.1f), new Vector2(5f, 0.45f), platformSprite);

        GameObject player = new GameObject("Player");
        player.tag = "Player";
        player.transform.position = new Vector3(-5f, -1.2f, 0f);
        SpriteRenderer playerRenderer = player.AddComponent<SpriteRenderer>();
        playerRenderer.sprite = playerSprite;
        playerRenderer.sortingOrder = 2;
        player.transform.localScale = new Vector3(0.72f, 1.15f, 1f);
        Rigidbody2D rb = player.AddComponent<Rigidbody2D>();
        rb.gravityScale = 3f;
        rb.freezeRotation = true;
        rb.interpolation = RigidbodyInterpolation2D.Interpolate;
        rb.collisionDetectionMode = CollisionDetectionMode2D.Continuous;
        BoxCollider2D playerCollider = player.AddComponent<BoxCollider2D>();
        playerCollider.size = new Vector2(0.85f, 0.95f);
        player.AddComponent<PlayerController>();

        CameraFollow2D follow = camera.gameObject.AddComponent<CameraFollow2D>();
        follow.SetTarget(player.transform);

        CreateCollectible(new Vector2(1f, -1.25f), coinSprite);
        CreateCollectible(new Vector2(3f, 0.45f), coinSprite);
        CreateCollectible(new Vector2(8f, 2.05f), coinSprite);
        CreateCollectible(new Vector2(13f, 3.65f), coinSprite);
        CreateCollectible(new Vector2(18f, 1.65f), coinSprite);
        CreateCollectible(new Vector2(24f, 3.05f), coinSprite);

        new GameObject("Game Manager").AddComponent<GameManager>();

        EditorBuildSettings.scenes = new[]
        {
            new EditorBuildSettingsScene(ScenePath, true)
        };
        EditorSceneManager.SaveScene(scene, ScenePath);
        AssetDatabase.SaveAssets();
        Debug.Log("Platformer2027: created a playable starter scene at " + ScenePath);
    }

    private static Sprite CreateSprite(string fileName, Color color)
    {
        string path = ArtPath + "/" + fileName;
        if (File.Exists(path)) return AssetDatabase.LoadAssetAtPath<Sprite>(path);

        Texture2D texture = new Texture2D(32, 32, TextureFormat.RGBA32, false);
        Color[] pixels = new Color[32 * 32];
        for (int i = 0; i < pixels.Length; i++) pixels[i] = color;
        texture.SetPixels(pixels);
        texture.Apply();
        byte[] png = texture.EncodeToPNG();
        Object.DestroyImmediate(texture);
        File.WriteAllBytes(path, png);
        AssetDatabase.ImportAsset(path);
        TextureImporter importer = (TextureImporter)AssetImporter.GetAtPath(path);
        importer.textureType = TextureImporterType.Sprite;
        importer.spritePixelsPerUnit = 32;
        importer.filterMode = FilterMode.Point;
        importer.SaveAndReimport();
        return AssetDatabase.LoadAssetAtPath<Sprite>(path);
    }

    private static void CreatePlatform(string name, Vector2 position, Vector2 size, Sprite sprite)
    {
        GameObject platform = new GameObject(name);
        platform.transform.position = position;
        platform.transform.localScale = new Vector3(size.x, size.y, 1f);
        SpriteRenderer renderer = platform.AddComponent<SpriteRenderer>();
        renderer.sprite = sprite;
        renderer.sortingOrder = 0;
        BoxCollider2D collider = platform.AddComponent<BoxCollider2D>();
        collider.size = Vector2.one;
    }

    private static void CreateCollectible(Vector2 position, Sprite sprite)
    {
        GameObject item = new GameObject("Collectible");
        item.transform.position = position;
        item.transform.localScale = Vector3.one * 0.42f;
        SpriteRenderer renderer = item.AddComponent<SpriteRenderer>();
        renderer.sprite = sprite;
        renderer.sortingOrder = 3;
        CircleCollider2D collider = item.AddComponent<CircleCollider2D>();
        collider.radius = 0.65f;
        collider.isTrigger = true;
        item.AddComponent<Collectible>();
    }
}